import { evaluateConcurrency } from "@/lib/realtime/concurrency";
import { evaluateCostGuards, type CostLimits } from "@/lib/realtime/costGuards";
import { getScene } from "@/lib/scenes";
import type { TutorStyle } from "@/shared/types";

/**
 * The token endpoint's decisions, with every side effect injected (plan 8.1).
 *
 * Keeping this out of the route handler is what makes the guard order testable:
 * a fake can count calls and fail the provider without a database or a network.
 * The handler supplies the real Supabase client and the real provider call.
 */

export interface IssuedToken {
  callId: string;
  clientSecret: string;
  interactionId: string;
  model: string;
  minutes: number;
}

export type TokenResult =
  | { ok: true; body: IssuedToken }
  | { ok: false; status: number; message: string };

export interface ProviderSession {
  interactionId: string;
  authToken: string;
}

export interface TokenDeps {
  getUser(): Promise<{ id: string } | null>;
  countUserCallsToday(userId: string): Promise<number>;
  countAllCallsToday(): Promise<number>;
  countActiveCalls(): Promise<number>;
  insertCall(row: {
    userId: string;
    sceneId: string;
    tutorStyle: TutorStyle;
    model: string;
  }): Promise<{ id: string }>;
  markCallFailed(callId: string): Promise<void>;
  createProviderSession(input: {
    sceneId: string;
    tutorStyle: TutorStyle;
    model: string;
  }): Promise<ProviderSession>;
  limits: CostLimits;
  concurrencyLimit: number;
  model: string;
}

export const NOT_SIGNED_IN_MESSAGE = "Sign in to start a call.";
export const UNKNOWN_SCENE_MESSAGE = "Unknown scene.";
export const PROVIDER_FAILED_MESSAGE = "The voice service did not answer. Try again.";

export async function issueRealtimeToken(
  input: { sceneId: string; tutorStyle: TutorStyle },
  deps: TokenDeps,
): Promise<TokenResult> {
  const user = await deps.getUser();
  if (!user) return { ok: false, status: 401, message: NOT_SIGNED_IN_MESSAGE };

  let scene;
  try {
    scene = getScene(input.sceneId);
  } catch {
    return { ok: false, status: 400, message: UNKNOWN_SCENE_MESSAGE };
  }

  const [userCallsToday, allCallsToday, activeCalls] = await Promise.all([
    deps.countUserCallsToday(user.id),
    deps.countAllCallsToday(),
    deps.countActiveCalls(),
  ]);

  const cost = evaluateCostGuards(deps.limits, { userCallsToday, allCallsToday });
  if (!cost.allowed) return { ok: false, status: cost.status, message: cost.message };

  const concurrency = evaluateConcurrency(deps.concurrencyLimit, activeCalls);
  if (!concurrency.allowed) {
    return { ok: false, status: concurrency.status, message: concurrency.message };
  }

  // The row is inserted only after every guard passes, so a refused call never
  // counts against the person's daily allowance.
  const call = await deps.insertCall({
    userId: user.id,
    sceneId: scene.id,
    tutorStyle: input.tutorStyle,
    model: deps.model,
  });

  let session: ProviderSession;
  try {
    session = await deps.createProviderSession({
      sceneId: scene.id,
      tutorStyle: input.tutorStyle,
      model: deps.model,
    });
  } catch {
    await deps.markCallFailed(call.id);
    return { ok: false, status: 502, message: PROVIDER_FAILED_MESSAGE };
  }

  return {
    ok: true,
    body: {
      callId: call.id,
      clientSecret: session.authToken,
      interactionId: session.interactionId,
      model: deps.model,
      minutes: scene.minutes,
    },
  };
}
