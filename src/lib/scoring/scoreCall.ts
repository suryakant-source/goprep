/**
 * The score (plan 6.2, Appendix B.3). Pure: the model fills a rubric, this decides
 * the number, so two people with the same facts always get the same score.
 *
 * The version goes into every stored score, because a formula that changes without
 * a version makes yesterday's 65 and today's 65 different things.
 */

export const SCORE_VERSION = 1;

export interface ScoreInput {
  goalsMet: number;                                                       // 0..3, from postProcess
  rubric: { fluency: number; clarity: number; grammar: number; confidence: number }; // 1..5
  wordsPerMinute: number | null;
  fillersPer100Words: number | null;                                      // null when fillers are not reliable
}

export interface CallScore {
  score: number;                                                          // 0..100
  parts: { task: number; language: number; delivery: number | null };      // each 0..100
  skills: { fluency: number; clarity: number; grammar: number; confidence: number };
  stars: 0 | 1 | 2 | 3;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** 100 inside 110..160 words a minute, falling to 0 at 50 and at 230. */
export function paceScore(wpm: number): number {
  if (wpm >= 110 && wpm <= 160) return 100;
  return Math.round(clamp(wpm < 110 ? ((wpm - 50) / 60) * 100 : ((230 - wpm) / 70) * 100, 0, 100));
}

/** 100 at 2 or fewer fillers per 100 words, 0 at 12 or more. */
export function fillerScore(per100: number): number {
  return Math.round(clamp(((12 - per100) / 10) * 100, 0, 100));
}

export function scoreCall(input: ScoreInput): CallScore {
  const met = clamp(Math.round(input.goalsMet), 0, 3) as 0 | 1 | 2 | 3;
  const pct = (n: number) => Math.round(((clamp(n, 1, 5) - 1) / 4) * 100);
  const skills = {
    fluency: pct(input.rubric.fluency),
    clarity: pct(input.rubric.clarity),
    grammar: pct(input.rubric.grammar),
    confidence: pct(input.rubric.confidence),
  };
  const task = Math.round((met / 3) * 100);
  const language = Math.round(
    (skills.fluency + skills.clarity + skills.grammar + skills.confidence) / 4,
  );

  const measured: number[] = [];
  if (input.wordsPerMinute !== null) measured.push(paceScore(input.wordsPerMinute));
  if (input.fillersPer100Words !== null) measured.push(fillerScore(input.fillersPer100Words));
  const delivery = measured.length
    ? Math.round(measured.reduce((a, b) => a + b, 0) / measured.length)
    : null;

  const score =
    delivery === null
      ? Math.round(task * 0.5 + language * 0.5)
      : Math.round(task * 0.4 + language * 0.4 + delivery * 0.2);

  return { score, parts: { task, language, delivery }, skills, stars: met };
}

/** A call earns a score only when there was enough speech to judge (plan 6.1). */
export function isScorable(c: { durationSec: number; userTurns: number; userWords: number }): boolean {
  return c.durationSec >= 60 && c.userTurns >= 4 && c.userWords >= 40;
}

/** The band a number falls in, for the words under the dial (plan 6.2). */
export function scoreBand(score: number): "Getting started" | "Building" | "Clear" | "Strong" {
  if (score < 40) return "Getting started";
  if (score < 60) return "Building";
  if (score < 80) return "Clear";
  return "Strong";
}
