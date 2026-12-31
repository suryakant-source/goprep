import { isLimitCode, LIMIT_MESSAGES, LIMIT_STATUS, type CallLimits } from "@/lib/plan/limits";
import type { CallKind, Scene, TutorStyle } from "@/shared/types";

/**
 * The token endpoint's decisions, with every side effect injected (plan 8.1, 14).
 *
 * Phase 1 counted rows and then inserted one, in separate requests, so two tabs
 * could both pass the last slot and deleting history reset the limit (F8, F9). The
 * count, the check and the insert are now one database call - `reserve_call` - and
 * this module is only the order of operations around it, which is why it can be
 * tested with a fake and no database.
 */

export interface IssuedToken {
  callId: string;
  clientSecret: string;
  interactionId: string;
  model: string;
  minutes: number;
  /** Seconds at which the server will end the call even if the browser has not. */
  hardStopSec: number;
}

export type TokenResult =
  | { ok: true; body: IssuedToken }
  | { ok: false; status: number; message: string; code?: string };

export interface ProviderSession {
  interactionId: string;
  authToken: string;
}

export interface ReserveResult {
  callId: string | null;
  error: string | null;
}

export interface TokenRequest {
  kind: CallKind;
  sceneId?: string;
  lessonId?: string;
  tutorStyle: TutorStyle;
}

export interface TokenDeps {
  getUser(): Promise<{ id: string } | null>;
  /** The scene for this call: a catalogue scene, the placement, or the lesson's own. */
  getScene(input: { kind: CallKind; sceneId?: string; lessonId?: string; userId: string }): Promise<Scene | null>;
  /** `reserve_call`: closes an abandoned call, checks every limit, inserts the row. */
  reserveCall(input: {
    userId: string;
    kind: CallKind;
    lessonId: string | null;
    scene: Scene;
    tutorStyle: TutorStyle;
    model: string;
    limits: CallLimits;
  }): Promise<ReserveResult>;
  createProviderSession(input: {
    scene: Scene;
    tutorStyle: TutorStyle;
    model: string;
  }): Promise<ProviderSession>;
  saveInteraction(callId: string, interactionId: string): Promise<void>;
  markCallFailed(callId: string): Promise<void>;
  limits: CallLimits;
  model: string;
}

export const NOT_SIGNED_IN_MESSAGE = LIMIT_MESSAGES.unauthorized;
export const UNKNOWN_SCENE_MESSAGE = "Unknown scene.";
export const PROVIDER_FAILED_MESSAGE = "The voice service did not answer. Try again.";

export async function issueRealtimeToken(input: TokenRequest, deps: TokenDeps): Promise<TokenResult> {
  const user = await deps.getUser();
  if (!user) return { ok: false, status: 401, message: NOT_SIGNED_IN_MESSAGE, code: "unauthorized" };

  if (input.kind === "lesson" && !input.lessonId) {
    return { ok: false, status: 400, message: UNKNOWN_SCENE_MESSAGE, code: "invalid" };
  }

  const scene = await deps.getScene({
    kind: input.kind,
    sceneId: input.sceneId,
    lessonId: input.lessonId,
    userId: user.id,
  });
  if (!scene) return { ok: false, status: 404, message: UNKNOWN_SCENE_MESSAGE, code: "not_found" };

  const reserved = await deps.reserveCall({
    userId: user.id,
    kind: input.kind,
    lessonId: input.lessonId ?? null,
    scene,
    tutorStyle: input.tutorStyle,
    model: deps.model,
    limits: deps.limits,
  });

  if (reserved.error || !reserved.callId) {
    const code = reserved.error ?? "invalid";
    if (isLimitCode(code)) {
      return { ok: false, status: LIMIT_STATUS[code], message: LIMIT_MESSAGES[code], code };
    }
    // An unknown code is a bug, not a message for a person: say so plainly and log it.
    console.error("reserve_call refused with an unknown code", code);
    return { ok: false, status: 500, message: "The call could not start. Try again.", code: "invalid" };
  }

  const callId = reserved.callId;

  let session: ProviderSession;
  try {
    session = await deps.createProviderSession({
      scene,
      tutorStyle: input.tutorStyle,
      model: deps.model,
    });
  } catch {
    // The minutes were reserved a moment ago; a call that never connected must not
    // keep them. Marking it failed lets the sweeper settle it at zero.
    await deps.markCallFailed(callId);
    return { ok: false, status: 502, message: PROVIDER_FAILED_MESSAGE };
  }

  await deps.saveInteraction(callId, session.interactionId);

  return {
    ok: true,
    body: {
      callId,
      clientSecret: session.authToken,
      interactionId: session.interactionId,
      model: deps.model,
      minutes: scene.minutes,
      hardStopSec: scene.minutes * 60 + 30,
    },
  };
}
