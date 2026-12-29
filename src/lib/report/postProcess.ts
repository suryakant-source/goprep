import type { CallReport } from "@/shared/schemas";
import type { SceneGoal } from "@/shared/types";

/**
 * Post-processing for the model's report (plan 10.2). The schema carries no
 * min/max limits - structured outputs must not - so the shape is enforced here:
 * three goals by id, three fixes, five phrases, scores clamped to 1..5, and the
 * star count derived from the goals rather than trusted from the model.
 */

export interface ProcessedReport {
  report: CallReport;
  stars: number;
}

const GOAL_IDS = ["g1", "g2", "g3"] as const;
const MAX_FIXES = 3;
const MAX_PHRASES = 5;
const MIN_SCORE = 1;
const MAX_SCORE = 5;

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return MIN_SCORE;
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Math.round(value)));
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

export function postProcess(report: CallReport, sceneGoals: SceneGoal[]): ProcessedReport {
  const goals = normalizeGoals(report.goals, sceneGoals);

  const processed: CallReport = {
    goals,
    fixes: report.fixes.slice(0, MAX_FIXES),
    phrases: report.phrases.slice(0, MAX_PHRASES),
    scores: {
      fluency: clampScore(report.scores.fluency),
      clarity: clampScore(report.scores.clarity),
      grammar: clampScore(report.scores.grammar),
      confidence: clampScore(report.scores.confidence),
    },
    summary: report.summary,
  };

  return { report: processed, stars: goals.filter((goal) => goal.met).length };
}
