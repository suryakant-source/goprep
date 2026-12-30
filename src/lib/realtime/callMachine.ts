/**
 * The call state machine (plan 8.3), pure so every transition is testable.
 *
 * Two additions beyond the plan, both from the owner:
 * - `connection_lost` exists because a phone in India will drop mid-sentence. The
 *   user gets a clear "we lost the connection" and can continue; the partial
 *   transcript is still usable for the report, because a dropped socket must not
 *   throw away the practice they just did.
 * - `endedBy` is carried on the state so the save step does not have to guess.
 */

export type CallState =
  | "idle"
  | "requesting_mic"
  | "connecting"
  | "live"
  | "wrapping_up"
  | "connection_lost"
  | "saving"
  | "done"
  | "error";

export type EndedBy = "user" | "timer" | "error";

export type CallEvent =
  | { type: "START" }
  | { type: "MIC_GRANTED" }
  | { type: "MIC_DENIED" }
  | { type: "CONNECTED" }
  | { type: "WRAP_UP_DUE" }
  | { type: "HARD_STOP" }
  | { type: "END_TAPPED" }
  | { type: "CONNECTION_LOST" }
  | { type: "RESUME_TAPPED" }
  | { type: "FAILED" }
  | { type: "SAVED" };

export interface CallSnapshot {
  state: CallState;
  endedBy?: EndedBy;
  /** Set when the transcript should be kept and offered for saving. */
  keepTranscript: boolean;
}

export const INITIAL_CALL: CallSnapshot = { state: "idle", keepTranscript: false };

export function callReducer(snapshot: CallSnapshot, event: CallEvent): CallSnapshot {
  const { state } = snapshot;

  switch (event.type) {
    case "START":
      return state === "idle" ? { state: "requesting_mic", keepTranscript: false } : snapshot;

    case "MIC_GRANTED":
      return state === "requesting_mic" ? { state: "connecting", keepTranscript: false } : snapshot;

    case "MIC_DENIED":
      return state === "requesting_mic"
        ? { state: "error", endedBy: "error", keepTranscript: false }
        : snapshot;

    case "CONNECTED":
      return state === "connecting" ? { state: "live", keepTranscript: false } : snapshot;

    case "WRAP_UP_DUE":
      return state === "live" ? { ...snapshot, state: "wrapping_up" } : snapshot;

    case "CONNECTION_LOST":
      // Losing the socket keeps whatever was said: the transcript is the practice.
      return state === "live" || state === "wrapping_up"
        ? { state: "connection_lost", keepTranscript: true }
        : snapshot;

    case "RESUME_TAPPED":
      return state === "connection_lost" ? { state: "connecting", keepTranscript: true } : snapshot;

    case "END_TAPPED":
      // Cancel before the call is live: back to the start, with nothing to save.
      if (state === "requesting_mic" || state === "connecting") {
        return { state: "idle", keepTranscript: false };
      }
      if (state === "live" || state === "wrapping_up") {
        return { state: "saving", endedBy: "user", keepTranscript: true };
      }
      if (state === "connection_lost") {
        return { state: "saving", endedBy: "user", keepTranscript: true };
      }
      return snapshot;

    case "HARD_STOP":
      return state === "wrapping_up" || state === "live"
        ? { state: "saving", endedBy: "timer", keepTranscript: true }
        : snapshot;

    case "FAILED":
      if (state === "saving" || state === "done") return snapshot;
      return { state: "error", endedBy: "error", keepTranscript: snapshot.keepTranscript };

    case "SAVED":
      return state === "saving" ? { ...snapshot, state: "done" } : snapshot;

    default:
      return snapshot;
  }
}

/** Seconds left before the wrap-up prompt: 30 seconds before the scene's end. */
export function wrapUpAtSeconds(minutes: number): number {
  return minutes * 60 - 30;
}

/** Seconds at which the call stops itself even if the user has not. */
export function hardStopAtSeconds(minutes: number): number {
  return minutes * 60 + 30;
}
