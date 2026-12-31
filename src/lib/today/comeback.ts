import { addDays } from "@/lib/today/week";

/**
 * The comeback: what Today says to someone who did not practise yesterday.
 *
 * The week strip already shows the gap; a gap with no words reads as a reproach and
 * a person closes the app. So the screen says the size of the gap in plain numbers,
 * says what still counts today, and says the run starts again - which is what the
 * streak already does (`welcomeBack` in week.ts). No guilt, no streak-loss warning,
 * no "your 12-day run is over" drama: that is the mechanic that makes people quit
 * rather than come back.
 *
 * Pure, so the arithmetic is a test rather than a screenshot.
 */

export interface ComebackFacts {
  /** Today, `YYYY-MM-DD`, in India's calendar. */
  today: string;
  /** The last day that counted, or null for someone who has never practised. */
  lastDay: string | null;
  /** Every day that counted, `YYYY-MM-DD`, newest first or any order. */
  litDays: string[];
}

export interface ComebackView {
  show: boolean;
  /** How many days between the last one that counted and today, not counting today. */
  missedDays: number;
  headline: string;
  line: string;
}

/**
 * Days between the last day that counted and today that did not count. Yesterday is
 * the first one that can be missed: practising today is what the screen is for.
 */
export function missedDaysBetween(facts: ComebackFacts): number {
  if (!facts.lastDay) return 0;
  if (facts.lastDay >= facts.today) return 0;
  const lit = new Set(facts.litDays);
  let missed = 0;
  let day = addDays(facts.lastDay, 1);
  while (day < facts.today) {
    if (!lit.has(day)) missed += 1;
    day = addDays(day, 1);
  }
  return missed;
}

export function comebackView(facts: ComebackFacts): ComebackView {
  const missedDays = missedDaysBetween(facts);

  if (missedDays === 0) {
    return { show: false, missedDays: 0, headline: "", line: "" };
  }

  return {
    show: true,
    missedDays,
    headline: missedDays === 1 ? "Yesterday went quiet" : `You missed ${missedDays} days`,
    line:
      missedDays === 1
        ? "One warm up today starts the run again. It counts on its own, without a call."
        : "Nothing is lost. One warm up today starts the run again, and it counts on its own.",
  };
}
