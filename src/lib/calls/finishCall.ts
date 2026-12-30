import { isScorable, scoreCall, type CallScore } from "@/lib/scoring/scoreCall";
import type { CallReport } from "@/shared/schemas";
import type { Metrics } from "@/lib/metrics";
import type { TranscriptTurn } from "@/shared/types";

/**
 * The finish-a-call order (plan section 14, steps 1-7), with every side effect
 * injected so the order itself is testable and each step is safe to repeat.
 *
 * The order matters and is the point of this module:
 *
 * 1. the call row is closed with the transcript the browser assembled;
 * 2. `settle_call` writes the real seconds (the first write wins, so a second
 *    completion cannot bill twice);
 * 3. Google is asked to cancel the session, because the browser may be gone;
 * 4. the report is written (Phase 1's checks, unchanged);
 * 5. `scoreCall` turns the rubric into a number - code decides, never the model;
 * 6. `apply_call_result` applies it exactly once: scores, skills, difficulty, stars,
 *    opening the next room, XP and the streak, all in one transaction;
 * 7. the review cards are inserted, ignoring duplicates.
 *
 * Steps 2, 6 and 7 can be repeated safely; the report is the only step that can
 * fail in a way the person sees, and the retry route exists for it.
 */

export interface FinishInput {
  callId: string;
  userId: string;
  sceneId: string;
  transcript: TranscriptTurn[];
  userSpeakingMs: number;
  eventsSeen?: number;
  /** Wall-clock seconds, from the server's own clock where the caller has one. */
  seconds: number;
  interactionId: string | null;
  /** The day the call started, in India. */
  startedAt: string;
}

export interface WrittenReport {
  status: "ready" | "failed";
  stars: number;
  error?: string;
  report?: CallReport;
  metrics?: Metrics;
}

export interface FinishDeps {
  /** Writes the closing columns on the call row. Safe to call twice. */
  closeCall(input: { callId: string; transcript: TranscriptTurn[]; eventsSeen?: number }): Promise<void>;
  settleCall(callId: string, seconds: number): Promise<void>;
  /** Cancels the provider session; a "not found" answer is not an error. */
  cancelProviderSession(interactionId: string): Promise<void>;
  writeReport(input: {
    callId: string;
    userId: string;
    sceneId: string;
    transcript: TranscriptTurn[];
    userSpeakingMs: number;
    eventsSeen?: number;
  }): Promise<WrittenReport>;
  applyCallResult(callId: string, score: CallScore): Promise<boolean>;
  /** Cards from the report: up to 3 fixes and 2 phrases, duplicates ignored. */
  insertCards(input: { userId: string; callId: string; report: CallReport }): Promise<number>;
}

export interface FinishOutcome {
  status: "completed";
  scorable: boolean;
  score: CallScore | null;
  reportStatus: "ready" | "failed";
  reportError?: string;
  cardsWritten: number;
}

/** Fillers are only scored when G0 proved the transcript keeps them (plan 6.2). */
export function fillersReliable(): boolean {
  return process.env.FILLERS_RELIABLE !== "false";
}

export async function finishCall(input: FinishInput, deps: FinishDeps): Promise<FinishOutcome> {
  await deps.closeCall({
    callId: input.callId,
    transcript: input.transcript,
    eventsSeen: input.eventsSeen,
  });

  await deps.settleCall(input.callId, Math.max(0, Math.round(input.seconds)));

  if (input.interactionId) {
    await deps.cancelProviderSession(input.interactionId).catch(() => {
      // Already ended, or never existed: nothing for a person to do about it.
    });
  }

  const written = await deps.writeReport({
    callId: input.callId,
    userId: input.userId,
    sceneId: input.sceneId,
    transcript: input.transcript,
    userSpeakingMs: input.userSpeakingMs,
    eventsSeen: input.eventsSeen,
  });

  if (written.status !== "ready" || !written.report || !written.metrics) {
    return {
      status: "completed",
      scorable: false,
      score: null,
      reportStatus: written.status,
      reportError: written.error,
      cardsWritten: 0,
    };
  }

  const userTurns = input.transcript.filter((turn) => turn.speaker === "user" && turn.text.trim() !== "").length;
  const userWords = input.transcript
    .filter((turn) => turn.speaker === "user")
    .reduce((sum, turn) => sum + turn.text.trim().split(/\s+/).filter(Boolean).length, 0);

  // Plan 6.1: a call that was too short keeps its minutes and its day, but earns no
  // score, no XP, no star.
  if (!isScorable({ durationSec: input.seconds, userTurns, userWords })) {
    return {
      status: "completed",
      scorable: false,
      score: null,
      reportStatus: "ready",
      cardsWritten: 0,
    };
  }

  const score = scoreCall({
    goalsMet: written.stars,
    rubric: written.report.scores,
    wordsPerMinute: written.metrics.wordsPerMinute,
    fillersPer100Words: fillersReliable() ? written.metrics.fillersPer100Words : null,
  });

  const applied = await deps.applyCallResult(input.callId, score);

  // A second completion for the same call applies nothing and writes no cards: the
  // first answer is the answer.
  const cardsWritten = applied
    ? await deps.insertCards({ userId: input.userId, callId: input.callId, report: written.report })
    : 0;

  return {
    status: "completed",
    scorable: true,
    score,
    reportStatus: "ready",
    cardsWritten,
  };
}
