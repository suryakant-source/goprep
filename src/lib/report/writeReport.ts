import type { SupabaseClient } from "@supabase/supabase-js";
import { getScene } from "@/lib/scenes";
import {
  generateReport,
  TOO_SHORT_MESSAGE,
  tooShortToReport,
} from "@/lib/report/generateReport";
import { computeMetrics } from "@/lib/metrics";
import type { TranscriptTurn } from "@/shared/types";

/**
 * Writes the reports row for a finished call (plan 10.1 steps 4-7).
 *
 * Called from the completion route and from the retry route, so the two cannot
 * drift: a call too short to judge gets an honest `failed` row with the reason
 * rather than a blank report, and a model failure gets `failed` with the message
 * the retry button will replace.
 *
 * `upsert` on call_id, because the retry route reruns this for the same call.
 */
export const NO_TRANSCRIPT_MESSAGE =
  "No transcript was received from the voice service";

export async function writeReportForCall(input: {
  admin: SupabaseClient;
  callId: string;
  userId: string;
  sceneId: string;
  transcript: TranscriptTurn[];
  userSpeakingMs: number;
  eventsSeen?: number;
}): Promise<{ status: "ready" | "failed"; stars: number; error?: string }> {
  const { admin, callId, userId, sceneId, transcript, userSpeakingMs } = input;

  if (tooShortToReport(transcript)) {
    // Two very different failures look identical from the outside, and the fix for
    // each is somewhere else: nobody spoke, or the caption events never arrived.
    const reason =
      input.eventsSeen === 0 ? NO_TRANSCRIPT_MESSAGE : TOO_SHORT_MESSAGE;
    await admin.from("reports").upsert(
      {
        call_id: callId,
        user_id: userId,
        status: "failed",
        report: null,
        metrics: computeMetrics(transcript, userSpeakingMs),
        stars: 0,
        report_model: null,
        error: reason,
      },
      { onConflict: "call_id" },
    );
    return { status: "failed", stars: 0, error: reason };
  }

  const scene = getScene(sceneId);

  try {
    const generated = await generateReport(scene, transcript, userSpeakingMs);
    await admin.from("reports").upsert(
      {
        call_id: callId,
        user_id: userId,
        status: "ready",
        report: generated.processed,
        metrics: generated.metrics,
        stars: generated.stars,
        report_model: generated.model,
        error: null,
      },
      { onConflict: "call_id" },
    );
    return { status: "ready", stars: generated.stars };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The report could not be written.";
    await admin.from("reports").upsert(
      {
        call_id: callId,
        user_id: userId,
        status: "failed",
        report: null,
        metrics: computeMetrics(transcript, userSpeakingMs),
        stars: 0,
        report_model: null,
        error: message,
      },
      { onConflict: "call_id" },
    );
    return { status: "failed", stars: 0, error: message };
  }
}
