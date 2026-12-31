/**
 * Which reminder, if any, a person gets right now (plan 15.1).
 *
 * The cron Worker runs every fifteen minutes and asks this. The rules are the plan's:
 *
 * - "One message a day at most, never between 9 PM and 7 AM, and never to someone who
 *   chose None, except plan_ending by email, which is about their account."
 * - daily: "at the chosen hour, if nothing is done today"; after 6 PM with a run of 3
 *   or more the words change to the run.
 * - comeback_3: three days after the last practice. comeback_7: seven days after, and
 *   "then nothing more until they return".
 * - plan_ending: three days before the plan ends.
 *
 * Pure: the caller reads the rows, this decides, the caller sends. The words are
 * returned with the decision so the sender cannot invent its own.
 */

export type ReminderKind = "daily" | "comeback_3" | "comeback_7" | "plan_ending";
export type ReminderChannel = "none" | "push" | "email";

export interface ReminderFacts {
  channel: ReminderChannel;
  /** 7 to 21, the hour the person chose, or null for no reminder. */
  reminderHour: number | null;
  /** Now, in India's clock. */
  hour: number;
  /** The day it is in India, `YYYY-MM-DD`. */
  today: string;
  /** Whether the day's target is already met. */
  dayDone: boolean;
  /** The current run of lit days. */
  runLength: number;
  /** The last day they practised, or null if they never have. */
  lastPracticeDay: string | null;
  /** The last day a reminder went out, so there is one a day at most. */
  lastReminderDay: string | null;
  /** The plan's last day, and how many days are left, for plan_ending. */
  planEndsOn: string | null;
  daysUntilPlanEnd: number | null;
  /** The next room's title, for comeback_3. */
  nextRoomTitle: string | null;
}

export interface Reminder {
  kind: ReminderKind;
  words: string;
}

/** "never between 9 PM and 7 AM": 21:00 up to 06:59 is quiet. */
export function isQuietHour(hour: number): boolean {
  return hour >= 21 || hour < 7;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

function daysSince(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

export const DAILY_WORDS = "Your warm up is ready. 5 cards, 2 minutes.";

export function runWords(runLength: number): string {
  return `2 minutes keeps your ${runLength} day run lit.`;
}

/**
 * The reminder due now, or null. Order of precedence when more than one applies: the
 * account first (plan_ending), then the longer absence, then the day's nudge, because
 * one message a day means the most useful one goes.
 */
export function dueReminder(facts: ReminderFacts): Reminder | null {
  if (isQuietHour(facts.hour)) return null;
  if (facts.lastReminderDay === facts.today) return null;
  if (facts.channel === "none" && facts.daysUntilPlanEnd !== 3) return null;

  // Three days before the plan ends, by email, whatever their reminder choice: 15.1
  // makes this the one exception to "never to someone who chose None", because it is
  // about their account rather than about practice.
  if (facts.daysUntilPlanEnd === 3 && facts.planEndsOn) {
    return {
      kind: "plan_ending",
      words: `Your plan ends on ${shortDate(facts.planEndsOn)}. It won't renew by itself. Your path and cards stay saved.`,
    };
  }

  if (facts.lastPracticeDay) {
    const away = daysSince(facts.lastPracticeDay, facts.today);
    if (away >= 7) {
      return { kind: "comeback_7", words: "Want to pick this up again? A 2 minute warm up is a good start." };
    }
    if (away >= 3) {
      const room = facts.nextRoomTitle ? ` Next: ${facts.nextRoomTitle}.` : "";
      return { kind: "comeback_3", words: `Your path is where you left it.${room}` };
    }
  }

  if (facts.channel === "none") return null;
  if (facts.reminderHour === null) return null;
  if (facts.dayDone) return null;
  if (facts.hour !== facts.reminderHour) return null;

  if (facts.hour >= 18 && facts.runLength >= 3) {
    return { kind: "daily", words: runWords(facts.runLength) };
  }
  return { kind: "daily", words: DAILY_WORDS };
}
