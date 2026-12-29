import type { CallReport } from "@/shared/schemas";
import type { SceneGoal, TranscriptTurn } from "@/shared/types";

/**
 * Post-processing for the model's report (plan 10.2). The schema carries no
 * min/max limits - structured outputs must not - so the shape is enforced here:
 * three goals by id, three fixes, five phrases, scores clamped to 1..5, and the
 * star count derived from the goals rather than trusted from the model.
 *
 * Quote verification. The system prompt says "Never invent quotes" and that a
 * fix's `said` must be copied exactly from a user turn, and a prompt is not an
 * enforcement. A practice report whose "you said" column contains words the
 * reader never said is worse than no feedback, because the reader cannot tell
 * the invented quote from the real one. So a fix survives only if its `said` is
 * found inside a user turn, compared with case, whitespace and punctuation
 * normalised - punctuation should not cost a good fix.
 *
 * Phrases are not checked: a phrase is a suggestion for what the user could have
 * said, not a claim about what they did say, so it is not a quote.
 */

export interface ProcessedReport {
  report: CallReport;
  stars: number;
  /** Fixes removed because their quote was not in any user turn. */
  droppedFixes: number;
}

const GOAL_IDS = ["g1", "g2", "g3"] as const;
const MAX_FIXES = 3;
const MAX_PHRASES = 5;
const MIN_SCORE = 1;
const MAX_SCORE = 5;

export const NO_VERIFIED_FIXES_NOTE =
  "No quotes in the feedback could be matched to what you said, so no fixes are shown.";

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return MIN_SCORE;
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Math.round(value)));
}

/** Lower-case, straight quotes, no punctuation, single spaces. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function userTextOf(transcript: TranscriptTurn[]): string {
  return normalizeForMatch(
    transcript
      .filter((turn) => turn.speaker === "user")
      .map((turn) => turn.text)
      .join(" \n "),
  );
}

/** One entry per goal id, in g1..g3 order; a goal the model skipped counts as not met. */
function normalizeGoals(
  goals: CallReport["goals"],
  sceneGoals: SceneGoal[],
): CallReport["goals"] {
  return GOAL_IDS.map((goalId) => {
    const found = goals.find((goal) => goal.goalId === goalId);
    if (found) return found;
    const sceneGoal = sceneGoals.find((goal) => goal.id === goalId);
    return {
      goalId,
      met: false,
      evidence: sceneGoal
        ? `No evidence in the transcript for: ${sceneGoal.text}`
        : "No evidence in the transcript.",
    };
  });
}

export function postProcess(
  report: CallReport,
  sceneGoals: SceneGoal[],
  transcript: TranscriptTurn[],
): ProcessedReport {
  const goals = normalizeGoals(report.goals, sceneGoals);
  const userText = userTextOf(transcript);

  const verifiedFixes = report.fixes.filter((fix) => {
    const said = normalizeForMatch(fix.said);
    return said.length > 0 && userText.includes(said);
  });
  const droppedFixes = report.fixes.length - verifiedFixes.length;
  const fixes = verifiedFixes.slice(0, MAX_FIXES);

  const summary =
    fixes.length === 0 && report.fixes.length > 0
      ? `${report.summary} ${NO_VERIFIED_FIXES_NOTE}`.trim()
      : report.summary;

  const processed: CallReport = {
    goals,
    fixes,
    phrases: report.phrases.slice(0, MAX_PHRASES),
    scores: {
      fluency: clampScore(report.scores.fluency),
      clarity: clampScore(report.scores.clarity),
      grammar: clampScore(report.scores.grammar),
      confidence: clampScore(report.scores.confidence),
    },
    summary,
  };

  return { report: processed, stars: goals.filter((goal) => goal.met).length, droppedFixes };
}
