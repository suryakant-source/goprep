import { describe, expect, it } from "vitest";
import { DAILY_WORDS, dueReminder, isQuietHour, runWords, type ReminderFacts } from "@/lib/reminders/when";

const base: ReminderFacts = {
  channel: "push",
  reminderHour: 20,
  hour: 20,
  today: "2026-12-30",
  dayDone: false,
  runLength: 1,
  lastPracticeDay: "2026-12-29",
  lastReminderDay: null,
  planEndsOn: null,
  daysUntilPlanEnd: null,
  nextRoomTitle: "Explain a Delay",
};

describe("quiet hours", () => {
  it("are 9 PM to 7 AM", () => {
    expect(isQuietHour(21)).toBe(true);
    expect(isQuietHour(23)).toBe(true);
    expect(isQuietHour(3)).toBe(true);
    expect(isQuietHour(6)).toBe(true);
    expect(isQuietHour(7)).toBe(false);
    expect(isQuietHour(20)).toBe(false);
  });

  it("stop every kind, even the account one", () => {
    const facts = { ...base, hour: 22, daysUntilPlanEnd: 3, planEndsOn: "2027-01-02", channel: "email" as const };
    expect(dueReminder(facts)).toBeNull();
  });
});

describe("one message a day", () => {
  it("does not send twice", () => {
    expect(dueReminder({ ...base, lastReminderDay: "2026-12-30" })).toBeNull();
  });

  it("sends again the next day", () => {
    expect(dueReminder({ ...base, lastReminderDay: "2026-12-29" })).not.toBeNull();
  });
});

describe("the daily nudge", () => {
  it("comes at the chosen hour, with the warm up words", () => {
    expect(dueReminder(base)).toEqual({ kind: "daily", words: DAILY_WORDS });
  });

  it("does not come at another hour", () => {
    expect(dueReminder({ ...base, hour: 19 })).toBeNull();
  });

  it("does not come once the day is done", () => {
    expect(dueReminder({ ...base, dayDone: true })).toBeNull();
  });

  it("talks about the run after 6 PM when there is a run of three or more", () => {
    expect(dueReminder({ ...base, runLength: 6 })).toEqual({ kind: "daily", words: runWords(6) });
    expect(dueReminder({ ...base, runLength: 2 })).toEqual({ kind: "daily", words: DAILY_WORDS });
    expect(dueReminder({ ...base, hour: 17, reminderHour: 17, runLength: 6 })).toEqual({
      kind: "daily",
      words: DAILY_WORDS,
    });
  });
});

describe("the comebacks", () => {
  it("three days after the last practice, naming the next room", () => {
    const facts = { ...base, lastPracticeDay: "2026-12-27", hour: 9 };
    expect(dueReminder(facts)).toEqual({
      kind: "comeback_3",
      words: "Your path is where you left it. Next: Explain a Delay.",
    });
  });

  it("seven days after, and nothing more until they return", () => {
    const facts = { ...base, lastPracticeDay: "2026-12-20", hour: 9 };
    expect(dueReminder(facts)).toEqual({
      kind: "comeback_7",
      words: "Want to pick this up again? A 2 minute warm up is a good start.",
    });
    const tenDays = { ...base, lastPracticeDay: "2026-12-10", hour: 9 };
    expect(dueReminder(tenDays)?.kind).toBe("comeback_7");
  });

  it("does not send a comeback in the first two days away", () => {
    expect(dueReminder({ ...base, lastPracticeDay: "2026-12-28", hour: 9 })).toBeNull();
  });
});

describe("the plan ending", () => {
  const ending = { ...base, daysUntilPlanEnd: 3, planEndsOn: "2027-01-02", channel: "email" as const };

  it("goes by email three days before, even to someone who chose none", () => {
    const facts = { ...ending, channel: "none" as const };
    expect(dueReminder(facts)).toEqual({
      kind: "plan_ending",
      words: "Your plan ends on 2 Jan. It won't renew by itself. Your path and cards stay saved.",
    });
  });

  it("comes before the day's nudge when both are due", () => {
    expect(dueReminder({ ...ending, reminderHour: 20, hour: 20 })?.kind).toBe("plan_ending");
  });

  it("also goes to someone whose reminders are push, since it is sent by email", () => {
    expect(dueReminder({ ...ending, channel: "push" })?.kind).toBe("plan_ending");
  });

  it("is not sent on another day", () => {
    expect(dueReminder({ ...ending, daysUntilPlanEnd: 4, channel: "none" })).toBeNull();
  });
});

describe("someone who chose None", () => {
  it("gets no daily nudge and no comeback", () => {
    expect(dueReminder({ ...base, channel: "none" })).toBeNull();
    expect(dueReminder({ ...base, channel: "none", lastPracticeDay: "2026-12-20", hour: 9 })).toBeNull();
  });
});
