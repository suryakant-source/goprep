import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireEnv } from "@/lib/env";
import { phase2Allowed, readPhase2Users } from "@/lib/flags";
import { STALE_CALL_MS } from "@/lib/calls/closeCall";
import { readConcurrencyLimit } from "@/lib/realtime/concurrency";
import { readCostLimits, startOfTodayIst } from "@/lib/realtime/costGuards";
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
import type { TutorStyle } from "@/shared/types";

/** A call that started this long ago and never finished is treated as gone. */
const ACTIVE_CALL_WINDOW_MS = 15 * 60_000;

const RequestSchema = z.object({
  sceneId: z.string().min(1),
  tutorStyle: z.enum(["kind", "strict"]),
});

/** Until the profile carries a difficulty (0003), a Phase 2 call uses the schema's own default. */
const PHASE2_DEFAULT_DIFFICULTY = 2;

async function createProviderSession(input: {
  sceneId: string;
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
  sceneId: string;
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
  const scene = getScene(input.sceneId);
  const body = buildGeminiInteractionRequest({
    scene,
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
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Bad request." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  // A call that is still `started` after the active window is not running: the tab
  // is gone, the socket died, or the phone slept. Without this the row stays
  // `started` for ever, which reads as a call in progress from yesterday and leaves
  // the report nothing to work from. Cheap, bounded, and it runs before the counts
  // that would otherwise include it.
  const now = new Date();
  await admin
    .from("calls")
    .update({ status: "failed", ended_by: "error", ended_at: now.toISOString() })
    .eq("status", "started")
    .lt("started_at", new Date(now.getTime() - STALE_CALL_MS).toISOString());

  // One person is in one call at a time. A tab that was closed mid-call leaves a
  // row at `started`, and counting it against the concurrency limit locks the same
  // person out of their next attempt for the whole active window - which is exactly
  // what happened to the first real user: three abandoned rows and a 429 saying all
  // lines were busy. Closing their own previous rows is honest (they are not on a
  // call) and it self-heals without a sweeper.
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();

  // The audio notice is a precondition, not a decoration: no acceptance, no call.
  if (currentUser) {
    const { data: profile } = await admin
      .from("profiles")
      .select("notice_accepted_at")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (!profile?.notice_accepted_at) {
      return NextResponse.json(
        { message: "Accept the notice about your voice before starting a call." },
        { status: 403 },
      );
    }
  }
  if (currentUser) {
    await admin
      .from("calls")
      .update({ status: "failed", ended_by: "error", ended_at: now.toISOString() })
      .eq("user_id", currentUser.id)
      .eq("status", "started");
  }

  const startOfToday = startOfTodayIst(new Date()).toISOString();
  const activeSince = new Date(Date.now() - ACTIVE_CALL_WINDOW_MS).toISOString();
  const provider = readRealtimeProvider();

  const result = await issueRealtimeToken(parsed.data, {
    getUser: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user ? { id: user.id } : null;
    },
    countUserCallsToday: async (userId) => {
      const { count } = await admin
        .from("calls")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .gte("started_at", startOfToday);
      return count ?? 0;
    },
    countAllCallsToday: async () => {
      const { count } = await admin
        .from("calls")
        .select("id", { count: "exact", head: true })
        .gte("started_at", startOfToday);
      return count ?? 0;
    },
    countActiveCalls: async () => {
      const { count } = await admin
        .from("calls")
        .select("id", { count: "exact", head: true })
        .eq("status", "started")
        .gte("started_at", activeSince);
      return count ?? 0;
    },
    insertCall: async (row) => {
      const { data, error } = await admin
        .from("calls")
        .insert({
          user_id: row.userId,
          scene_id: row.sceneId,
          tutor_style: row.tutorStyle,
          realtime_model: row.model,
          status: "started",
        })
        .select("id")
        .single();
      if (error || !data) throw new Error("could not create the call");
      return { id: data.id as string };
    },
    markCallFailed: async (callId) => {
      await admin.from("calls").update({ status: "failed" }).eq("id", callId);
    },
    // The Phase 2 prompt and session settings are for the flag group only, so a
    // Phase 1 user's call is byte for byte what it was before this change.
    createProviderSession: (input) =>
      createProviderSession({
        ...input,
        phase2: phase2Allowed(readPhase2Users(), currentUser?.email)
          ? { difficulty: PHASE2_DEFAULT_DIFFICULTY }
          : undefined,
      }),
    limits: readCostLimits(),
    concurrencyLimit: readConcurrencyLimit(),
    model: readRealtimeModel(provider),
  });

  if (!result.ok) {
    return NextResponse.json({ message: result.message }, { status: result.status });
  }

  return NextResponse.json(result.body, { headers: { "Cache-Control": "no-store" } });
}
