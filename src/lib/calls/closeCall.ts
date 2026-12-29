import type { CompleteCallRequest } from "@/shared/types";

/**
 * Closing a call, decided without touching a database.
 *
 * Three things this has to survive, because they all happen:
 * - the End button, the timer's hard stop, and a closing tab all race to close the
 *   same call, so a second write must not overwrite the first;
 * - a call that never gets a completion event must not stay `started` for ever, or
 *   the report has nothing to read and the history shows a call still in progress
 *   from yesterday;
 * - someone else's call id must not be closable.
 */

export type CloseOutcome =
  | { kind: "not_found" }
  | { kind: "forbidden" }
  | { kind: "already_closed"; status: "completed" | "failed" }
  | { kind: "close"; patch: ClosePatch };

export interface CallRow {
  id: string;
  user_id: string;
  status: "started" | "completed" | "failed";
  started_at: string;
}

export interface ClosePatch {
  status: "completed";
  ended_at: string;
  duration_sec: number;
  user_speaking_ms: number;
  ended_by: "user" | "timer" | "error";
  transcript: CompleteCallRequest["transcript"];
}

export function decideClose(input: {
  call: CallRow | null;
  userId: string;
  body: CompleteCallRequest;
  now: Date;
}): CloseOutcome {
  const { call, userId, body, now } = input;

  if (!call) return { kind: "not_found" };
  if (call.user_id !== userId) return { kind: "forbidden" };
  if (call.status !== "started") return { kind: "already_closed", status: call.status };

  // Wall-clock length is recomputed from the row's start rather than trusted from
  // the browser: a phone that slept through the call reports a nonsense duration,
  // and the report is read as fact.
  const wallSeconds = Math.max(0, Math.round((now.getTime() - new Date(call.started_at).getTime()) / 1000));
  const durationSec = body.durationSec > 0 ? Math.min(body.durationSec, wallSeconds || body.durationSec) : wallSeconds;

  return {
    kind: "close",
    patch: {
      status: "completed",
      ended_at: now.toISOString(),
      duration_sec: durationSec,
      user_speaking_ms: Math.max(0, Math.round(body.userSpeakingMs)),
      ended_by: body.endedBy,
      transcript: body.transcript,
    },
  };
}

/**
 * A call still `started` after this long is not running: the browser tab is gone,
 * the socket died, or the phone slept. Fifteen minutes matches the window the token
 * endpoint already uses when it counts active calls, so the two cannot disagree
 * about what "active" means.
 */
export const STALE_CALL_MS = 15 * 60_000;

export function isStale(startedAt: string, now: Date): boolean {
  const started = new Date(startedAt).getTime();
  if (Number.isNaN(started)) return true;
  return now.getTime() - started > STALE_CALL_MS;
}
