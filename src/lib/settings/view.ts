/**
 * The Settings screen (plan 10.12).
 *
 * "Name, job, daily target, reminder time and channel, voice notice (read it again),
 * Delete my calls and reports (keeps path, streak and used minutes, and says so),
 * Delete my account (typed confirmation 'delete', removes everything except the usage
 * ledger, which holds no content), sign out, help email."
 *
 * The two deletions are the part worth writing down: they promise different things and
 * a person reading the screen has to be able to tell them apart at a glance.
 */

export type DailyTarget = "light" | "full";
export type ReminderChannel = "none" | "push" | "email";

export interface SettingsFacts {
  displayName: string | null;
  targetRole: string | null;
  dailyTarget: DailyTarget;
  /** 7 to 21, or null when no reminder is set. */
  reminderHour: number | null;
  reminderChannel: ReminderChannel;
}

export interface SettingsRow {
  key: "name" | "job" | "target" | "reminder" | "voice";
  label: string;
  value: string;
}

const CHANNEL_WORDS: Record<ReminderChannel, string> = {
  none: "no reminder",
  push: "by notification",
  email: "by email",
};

/** "8 PM" from 20, "7 AM" from 7, and noon and midnight said properly. */
export function hourLabel(hour: number): string {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error(`hour must be 0 to 23, got ${hour}`);
  if (hour === 0) return "midnight";
  if (hour === 12) return "noon";
  const suffix = hour < 12 ? "AM" : "PM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

/** "Every day at 8 PM, by notification" or "No reminder". */
export function reminderLabel(hour: number | null, channel: ReminderChannel): string {
  if (hour === null || channel === "none") return "No reminder";
  return `Every day at ${hourLabel(hour)}, ${CHANNEL_WORDS[channel]}`;
}

/** The five rows at the top of the screen, with what each one currently says. */
export function settingsRows(facts: SettingsFacts): SettingsRow[] {
  return [
    { key: "name", label: "Name", value: facts.displayName?.trim() || "Not set" },
    { key: "job", label: "Job", value: facts.targetRole?.trim() || "Not set" },
    {
      key: "target",
      label: "Daily target",
      value: facts.dailyTarget === "light" ? "Light, about 5 minutes" : "Full, about 10 minutes",
    },
    { key: "reminder", label: "Reminder", value: reminderLabel(facts.reminderHour, facts.reminderChannel) },
    { key: "voice", label: "Voice notice", value: "Read it again" },
  ];
}

/**
 * "Delete my calls and reports (keeps path, streak and used minutes, and says so)".
 * The sentence is the promise, so it names what stays as well as what goes.
 */
export const DELETE_CALLS_TITLE = "Delete my calls and reports";
export const DELETE_CALLS_COPY =
  "Your recordings, transcripts, reports and cards are deleted. Your path, your streak and the minutes you have used stay.";

/**
 * "Delete my account (typed confirmation 'delete', removes everything except the usage
 * ledger, which holds no content)".
 */
export const DELETE_ACCOUNT_TITLE = "Delete my account";
export const DELETE_ACCOUNT_COPY =
  "Everything is deleted except the record of minutes used, which holds no words and no personal details.";
export const DELETE_ACCOUNT_WORD = "delete";

/** The typed word has to be exactly "delete", which is what the route's schema accepts. */
export function canDeleteAccount(typed: string): boolean {
  return typed === DELETE_ACCOUNT_WORD;
}
