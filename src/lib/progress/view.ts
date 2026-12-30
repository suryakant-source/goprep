import { SKILLS, type Skill } from "@/lib/path/generate/choices";
import { addDays, mondayOf } from "@/lib/today/week";

/**
 * The Progress screen (plan 10.10).
 *
 * "Score over time: a line of call scores for the last 30 days with the 5 call
 * average. With fewer than 5 calls: 'After {n} more calls you'll see your trend.'
 * Four skills as bars with one sentence on the weakest ... This month: a grid of
 * windows by day. Totals: calls, minutes spoken, phrases learned, longest run."
 *
 * Pure: the screen reads the rows and draws what this returns.
 */

export const TREND_WINDOW_DAYS = 30;
export const TREND_MIN_CALLS = 5;

export interface ScoredCall {
  /** The India calendar day the call started, `YYYY-MM-DD`. */
  day: string;
  score: number;
}

export interface TrendPoint {
  day: string;
  /** Null on a day with no scored call, so the line has gaps rather than zeros. */
  score: number | null;
}

export interface ScoreTrend {
  points: TrendPoint[];
  /** The average of the last five scored calls, rounded, or null with too few. */
  average: number | null;
  /** How many more calls are needed before the trend shows; null once it does. */
  needsMore: number | null;
  /** The line under the chart, ready to show. */
  note: string;
}

/**
 * The score line for the last thirty days. The average is of the last five scored
 * calls, not of the thirty days, because a quiet week should not drag a good one down.
 */
export function scoreTrend(calls: ScoredCall[], today: string): ScoreTrend {
  const first = addDays(today, -(TREND_WINDOW_DAYS - 1));
  const byDay = new Map<string, number>();
  for (const call of calls) {
    if (call.day < first || call.day > today) continue;
    // The best score of a day is the day's point; two calls on one day should not
    // average into a third number nobody made.
    const existing = byDay.get(call.day);
    if (existing === undefined || call.score > existing) byDay.set(call.day, call.score);
  }

  const points: TrendPoint[] = Array.from({ length: TREND_WINDOW_DAYS }, (_, index) => {
    const day = addDays(first, index);
    return { day, score: byDay.get(day) ?? null };
  });

  const scored = calls.filter((call) => call.day <= today).sort((a, b) => (a.day < b.day ? 1 : -1));
  const lastFive = scored.slice(0, TREND_MIN_CALLS);
  const enough = scored.length >= TREND_MIN_CALLS;
  const average = enough ? Math.round(lastFive.reduce((sum, call) => sum + call.score, 0) / lastFive.length) : null;

  return {
    points,
    average,
    needsMore: enough ? null : TREND_MIN_CALLS - scored.length,
    note: enough
      ? `${TREND_MIN_CALLS} call average: ${average}`
      : `After ${TREND_MIN_CALLS - scored.length} more calls you'll see your trend.`,
  };
}

export interface SkillBar {
  skill: Skill;
  label: string;
  rating: number;
  /** True for the weakest skill, which carries the sentence. */
  weakest: boolean;
}

const LABELS: Record<Skill, string> = {
  fluency: "Fluency",
  clarity: "Clarity",
  grammar: "Grammar",
  confidence: "Confidence",
};

/** The four bars, and the sentence on the weakest one (10.10). */
export function skillBars(ratings: Partial<Record<Skill, { rating: number; samples: number }>>): {
  bars: SkillBar[];
  sentence: string | null;
} {
  const measured = SKILLS.filter((skill) => (ratings[skill]?.samples ?? 0) > 0);
  const bars: SkillBar[] = SKILLS.map((skill) => ({
    skill,
    label: LABELS[skill],
    rating: Math.round(ratings[skill]?.rating ?? 0),
    weakest: false,
  }));

  if (measured.length === 0) return { bars, sentence: null };

  const weakest = [...measured].sort((left, right) => {
    const a = ratings[left]?.rating ?? 0;
    const b = ratings[right]?.rating ?? 0;
    if (a !== b) return a - b;
    return SKILLS.indexOf(left) - SKILLS.indexOf(right);
  })[0];

  for (const bar of bars) bar.weakest = bar.skill === weakest;
  return {
    bars,
    sentence: `${LABELS[weakest]} needs the most work. Your next rooms use it more.`,
  };
}

export interface MonthDay {
  date: string;
  day: number;
  lit: boolean;
  today: boolean;
  /** Days from the start of the month that fall before today and were not practised. */
  missed: boolean;
}

/** The month's grid of windows (10.10), with the week starting on Monday like the strip. */
export function monthGrid(options: { month: string; today: string; litDays: string[] }): MonthDay[] {
  const [year, month] = options.month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lit = new Set(options.litDays);

  return Array.from({ length: daysInMonth }, (_, index) => {
    const date = `${options.month}-${String(index + 1).padStart(2, "0")}`;
    return {
      date,
      day: index + 1,
      lit: lit.has(date),
      today: date === options.today,
      missed: date < options.today && !lit.has(date),
    };
  });
}

/** How many empty windows to draw before the first day, so the grid starts on a Monday. */
export function monthLeadingBlanks(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  const first = `${month}-01`;
  const monday = mondayOf(first);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  void monday;
  return start === 0 ? 6 : start - 1;
}

export interface Totals {
  calls: number;
  minutesSpoken: number;
  phrasesLearned: number;
  longestRun: number;
}

/** The four totals as the lines the screen shows (10.10). */
export function totalLines(totals: Totals): { label: string; value: string }[] {
  return [
    { label: "Calls", value: String(totals.calls) },
    { label: "Minutes spoken", value: String(Math.round(totals.minutesSpoken)) },
    { label: "Phrases learned", value: String(totals.phrasesLearned) },
    { label: "Longest run", value: `${totals.longestRun} day${totals.longestRun === 1 ? "" : "s"}` },
  ];
}
