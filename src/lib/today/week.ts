/**
 * The week strip and the day complete screen (plan 10.3 and 10.8).
 *
 * 10.3: "7 windows, Monday to Sunday. Lit for practice days, an outline with a dash
 * for a rest day used, today outlined in blue. Text: '6 days lit' and '1 rest day
 * ready'."
 *
 * 10.8: "One quiet full screen when the target is met ... '6 days lit', today's
 * score, 'Tomorrow: {next room title}' ... At days 1, 3, 7, 14, 30 and then every 50
 * it adds one line."
 *
 * The plan gives no words for the milestone line, so this returns which milestone it
 * is and leaves the sentence to the screen and the design. Inventing a sentence here
 * would put unapproved copy in front of people.
 *
 * Dates are `YYYY-MM-DD` in India's calendar day, which the server decides (5.3).
 */

export type DayMark = "lit" | "rest" | "today" | "missed" | "future";

export interface WeekDay {
  date: string;
  /** Monday to Sunday. */
  weekday: string;
  mark: DayMark;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const next = toUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return toIso(next);
}

/** The Monday of the week that holds `date`. */
export function mondayOf(date: string): string {
  const day = toUtc(date).getUTCDay(); // 0 is Sunday
  const back = day === 0 ? 6 : day - 1;
  return addDays(date, -back);
}

/**
 * The seven windows of the week that holds `today`. A day is lit if it was practised,
 * a rest day if one was used there, today if it is today, missed if it has gone by
 * without either, and future if it has not come yet.
 */
export function weekStrip(options: { today: string; litDays: string[]; restDays: string[] }): WeekDay[] {
  const monday = mondayOf(options.today);
  const lit = new Set(options.litDays);
  const rest = new Set(options.restDays);

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    let mark: DayMark;
    if (date === options.today) mark = "today";
    else if (lit.has(date)) mark = "lit";
    else if (rest.has(date)) mark = "rest";
    else if (date < options.today) mark = "missed";
    else mark = "future";
    return { date, weekday: WEEKDAYS[index], mark };
  });
}

/** How many windows in the strip are lit. */
export function litCount(days: WeekDay[]): number {
  return days.filter((day) => day.mark === "lit").length;
}

/**
 * Rest days ready (5.3): "Everyone starts with 1 rest day. Every 7th day in a row adds
 * one, up to 2. Missed days use them automatically."
 */
export function restDaysReady(runLength: number, restDaysUsed: number): number {
  const earned = Math.min(2, 1 + Math.floor(Math.max(0, runLength) / 7));
  return Math.max(0, earned - Math.max(0, restDaysUsed));
}

/** "6 days lit". */
export function daysLitLine(count: number): string {
  return `${count} day${count === 1 ? "" : "s"} lit`;
}

/** "1 rest day ready", or "2 rest days ready". */
export function restReadyLine(count: number): string {
  if (count <= 0) return "No rest days left";
  return `${count} rest day${count === 1 ? "" : "s"} ready`;
}

/** The day complete line when the run has just started again (5.3). */
export function welcomeBack(longestRun: number): string {
  return `Welcome back. Your longest run is ${longestRun} day${longestRun === 1 ? "" : "s"}. Today starts a new one.`;
}

/**
 * Which milestone this day in the run is: 1, 3, 7, 14, 30, then every 50. Null on any
 * other day, which means no extra line.
 */
export function milestoneFor(dayInRun: number): number | null {
  if (dayInRun === 1 || dayInRun === 3 || dayInRun === 7 || dayInRun === 14 || dayInRun === 30) {
    return dayInRun;
  }
  if (dayInRun > 30 && (dayInRun - 30) % 50 === 0) return dayInRun;
  return null;
}

export interface DayComplete {
  /** "6 days lit", from the strip. */
  daysLit: string;
  /** The score the day finished on, or null if the day was lit without a scored call. */
  score: number | null;
  /** "Tomorrow: <room title>", or the line for a building that is finished. */
  tomorrow: string;
  /** The milestone, if today is one. The screen owns the sentence. */
  milestone: number | null;
  /** The welcome-back line, only when the run has just started again. */
  welcomeBack: string | null;
}

/** The day complete screen's content, from the day's own facts. */
export function dayComplete(options: {
  today: string;
  litDays: string[];
  restDays: string[];
  score: number | null;
  nextRoomTitle: string | null;
  buildingFinished?: boolean;
  dayInRun: number;
  longestRun: number;
  runJustRestarted?: boolean;
}): DayComplete {
  const strip = weekStrip({ today: options.today, litDays: options.litDays, restDays: options.restDays });
  return {
    daysLit: daysLitLine(litCount(strip)),
    score: options.score,
    tomorrow: options.buildingFinished
      ? "Tomorrow: your next building is being built"
      : options.nextRoomTitle
        ? `Tomorrow: ${options.nextRoomTitle}`
        : "Tomorrow: a room of your choice",
    milestone: milestoneFor(options.dayInRun),
    welcomeBack: options.runJustRestarted ? welcomeBack(options.longestRun) : null,
  };
}
