import { NextResponse, type NextRequest } from "next/server";
import { requireEnv } from "@/lib/env";
import { phase2Allowed, readPhase2Users } from "@/lib/flags";
import { LIMIT_MESSAGES, readCallLimits } from "@/lib/plan/limits";
import {
  buildGeminiHeaders,
  buildGeminiInteractionRequest,
  GEMINI_INTERACTIONS_URL,
  geminiAuthTokensUrl,
  readAuthToken,
  readInteractionId,
} from "@/lib/realtime/gemini";
import { issueRealtimeToken, type ProviderSession } from "@/lib/realtime/issueToken";
import {
  readRealtimeModel,
  readRealtimeProvider,
  realtimeApiKeyVariable,
} from "@/lib/realtime/provider";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getScene } from "@/lib/scenes";
import { RealtimeTokenRequestSchema } from "@/shared/schemas";
import type { CallKind, Scene, TutorStyle } from "@/shared/types";

/** Until the profile carries a difficulty (0003), a Phase 2 call uses the schema's own default. */
const PHASE2_DEFAULT_DIFFICULTY = 2;

async function createProviderSession(input: {
  scene: Scene;
  tutorStyle: TutorStyle;
  model: string;
  phase2?: { difficulty: number };
}): Promise<ProviderSession> {
  try {
    return await createProviderSessionUnlogged(input);
  } catch (error) {
    // The caller turns this into "the voice service did not answer", which is the
    // right thing to tell a person and the wrong thing to leave in the logs: the
    // difference between a bad key, a busy model and a rejected request is only
    // visible in the message underneath.
    console.error("provider session failed", error instanceof Error ? error.message : error);
    throw error;
  }
}

async function createProviderSessionUnlogged(input: {
  scene: Scene;
  tutorStyle: TutorStyle;
  model: string;
  phase2?: { difficulty: number };
}): Promise<ProviderSession> {
  const provider = readRealtimeProvider();
  if (provider !== "gemini") {
    // Only the Gemini track is wired; the interface exists so the other one is a
    // small module rather than a rewrite.
    throw new Error("provider not wired");
  }

  const apiKey = requireEnv(realtimeApiKeyVariable(provider));
  const body = buildGeminiInteractionRequest({
    scene: input.scene,
    tutorStyle: input.tutorStyle,
    model: input.model,
    phase2: input.phase2,
  });

  const created = await fetch(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    headers: buildGeminiHeaders(apiKey),
    body: JSON.stringify(body),
  });
  if (!created.ok) throw new Error(`interaction failed: ${created.status}`);

  const interactionId = readInteractionId(await created.json());
  if (!interactionId) throw new Error("interaction id missing");

  const minted = await fetch(geminiAuthTokensUrl(interactionId), {
    method: "POST",
    headers: buildGeminiHeaders(apiKey),
  });
  if (!minted.ok) throw new Error(`auth token failed: ${minted.status}`);

  const authToken = readAuthToken(await minted.json());
  if (!authToken) throw new Error("auth token missing");

  return { interactionId, authToken };
}

export async function POST(request: NextRequest) {
  const parsed = RealtimeTokenRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ code: "invalid", message: LIMIT_MESSAGES.invalid }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { code: "unauthorized", message: LIMIT_MESSAGES.unauthorized },
      { status: 401 },
    );
  }

  // The audio notice is a precondition, not a decoration: no acceptance, no call.
  const { data: profile } = await admin
    .from("profiles")
    .select("notice_accepted_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profile?.notice_accepted_at) {
    return NextResponse.json({ code: "consent", message: LIMIT_MESSAGES.consent }, { status: 403 });
  }

  const provider = readRealtimeProvider();
  const limits = readCallLimits();

  const result = await issueRealtimeToken(parsed.data, {
    getUser: async () => ({ id: user.id }),

    getScene: async ({ kind, sceneId, lessonId }: { kind: CallKind; sceneId?: string; lessonId?: string }) => {
      // A lesson's scene is whatever was stored when the floor was built, so an old
      // lesson keeps the words it was created with.
      if (kind === "lesson" && lessonId) {
        const { data } = await admin
          .from("lessons")
          .select("scene")
          .eq("id", lessonId)
          .eq("user_id", user.id)
          .maybeSingle();
        return (data?.scene as Scene | undefined) ?? null;
      }
      try {
        return getScene(sceneId ?? "");
      } catch {
        return null;
      }
    },

    // One call: closes the caller's abandoned call, checks every limit and reserves
    // the minutes under one lock (F8, F9, F10). Two tabs cannot both pass.
    reserveCall: async (row) => {
      const { data, error } = await admin.rpc("reserve_call", {
        p_user: row.userId,
        p_kind: row.kind,
        p_lesson: row.lessonId,
        p_scene: row.scene,
        p_style: row.tutorStyle,
        p_model: row.model,
        p_free_total_sec: row.limits.freeTotalSec,
        p_day_sec: row.limits.daySec,
        p_all_day_sec: row.limits.allDaySec,
        p_max_active: row.limits.maxActive,
      });
      if (error) {
        // The function is the only thing that knows why; a missing migration shows up
        // here, so the message is logged rather than swallowed.
        console.error("reserve_call failed", error.message);
        return { callId: null, error: "invalid" };
      }
      const first = (Array.isArray(data) ? data[0] : data) as
        | { call_id: string | null; error: string | null }
        | undefined;
      return { callId: first?.call_id ?? null, error: first?.error ?? null };
    },

    // The Phase 2 prompt and session settings are for the flag group only, so a
    // Phase 1 user's call is byte for byte what it was before this change.
    createProviderSession: (input) =>
      createProviderSession({
        ...input,
        phase2: phase2Allowed(readPhase2Users(), user.email)
          ? { difficulty: PHASE2_DEFAULT_DIFFICULTY }
          : undefined,
      }),

    // The provider's session id is what lets the server cancel an overrun call, so it
    // is saved as soon as it exists. It is not fatal to the call if the column is not
    // there yet (0003 adds it).
    saveInteraction: async (callId, interactionId) => {
      const { error } = await admin
        .from("calls")
        .update({ provider_interaction_id: interactionId })
        .eq("id", callId);
      if (error) console.error("could not save the interaction id", error.message);
    },

    markCallFailed: async (callId) => {
      await admin.from("calls").update({ status: "failed", ended_by: "error" }).eq("id", callId);
    },

    limits,
    model: readRealtimeModel(provider),
  });

  if (!result.ok) {
    return NextResponse.json(
      { code: result.code, message: result.message },
      { status: result.status },
    );
  }

  return NextResponse.json(result.body, { headers: { "Cache-Control": "no-store" } });
}
