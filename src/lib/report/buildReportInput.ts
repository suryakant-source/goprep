import type { Metrics } from "@/lib/metrics";
import type { Scene, TranscriptTurn } from "@/shared/types";

/**
 * The report prompt's inputs (plan 10.2), with one amendment recorded in
 * DEVIATIONS.md: the numbers we already measured - pace and filler counts - go
 * into the prompt. A coach that judges fluency without them is guessing at
 * something the code knows.
 */

export const REPORT_SYSTEM_PROMPT = `You are an English speaking coach for Indian professionals. You review a transcript of a short role-play practice call and give practical feedback.

Rules:
- Judge only what the user actually said in the transcript. Never invent quotes.
- In "fixes", "said" must be copied exactly from a user turn. Pick the 3 changes that would most improve how the user sounds at work. Prefer the detected slips when they are real problems.
- Keep every explanation to one short sentence in simple English.
- "phrases" are 3 to 5 natural phrases the user could have used in this scene.
- Scores are 1 to 5 (1 = very hard to follow, 3 = understandable with some errors, 5 = fluent and natural).
- Mark a goal as met only if the user clearly did it, even if their grammar was imperfect.
- Ignore transcription errors that are obviously caused by the speech-to-text, such as a single odd word.`;

function goalsBlock(scene: Scene): string {
  return scene.goals.map((goal) => `${goal.id}: ${goal.text}`).join("\n");
}

function slipsBlock(metrics: Metrics): string {
  if (metrics.slips.length === 0) return "(none detected)";
  return metrics.slips.map((slip) => `- "${slip.said}" -> "${slip.better}"`).join("\n");
}

function measuredBlock(metrics: Metrics): string {
  const pace =
    metrics.wordsPerMinute === null
      ? "- Pace: not enough speech to measure."
      : `- Pace: ${metrics.wordsPerMinute} words per minute (under about 110 is slow, over 170 is fast).`;

  const fillers =
    metrics.fillerCount === 0
      ? "- Fillers: none counted."
      : `- Fillers: ${metrics.fillerCount} in ${metrics.userWords} words (${metrics.fillersPer100Words} per 100 words).` +
        (metrics.topFillers.length > 0
          ? ` Most used: ${metrics.topFillers.map((filler) => `${filler.word} (${filler.count})`).join(", ")}.`
          : "");

  return [pace, fillers].join("\n");
}

function transcriptBlock(transcript: TranscriptTurn[]): string {
  return transcript
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((turn) => `${turn.speaker === "ai" ? "AI" : "USER"}: ${turn.text}`)
    .join("\n");
}

export function buildReportInput(
  scene: Scene,
  transcript: TranscriptTurn[],
  metrics: Metrics,
): string {
  return `SCENE: ${scene.title}. The AI played ${scene.persona.name}, ${scene.persona.role}.
GOALS:
${goalsBlock(scene)}

DETECTED SLIPS (from automatic rules, may be empty):
${slipsBlock(metrics)}

MEASURED (computed from the transcript; use these numbers, do not estimate your own):
${measuredBlock(metrics)}

TRANSCRIPT:
${transcriptBlock(transcript)}`;
}
