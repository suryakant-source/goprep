import { describe, expect, it } from "vitest";
import {
  DELETE_ACCOUNT_COPY,
  DELETE_ACCOUNT_WORD,
  DELETE_CALLS_COPY,
  canDeleteAccount,
  hourLabel,
  reminderLabel,
  settingsRows,
} from "@/lib/settings/view";

describe("hourLabel", () => {
  it("says the hours people set reminders for", () => {
    expect(hourLabel(7)).toBe("7 AM");
    expect(hourLabel(11)).toBe("11 AM");
    expect(hourLabel(12)).toBe("noon");
    expect(hourLabel(13)).toBe("1 PM");
    expect(hourLabel(20)).toBe("8 PM");
    expect(hourLabel(0)).toBe("midnight");
  });

  it("refuses an hour that is not on a clock", () => {
    expect(() => hourLabel(24)).toThrow(/hour/);
    expect(() => hourLabel(-1)).toThrow(/hour/);
  });
});

describe("reminderLabel", () => {
  it("says no reminder when there is none", () => {
    expect(reminderLabel(null, "none")).toBe("No reminder");
    expect(reminderLabel(20, "none")).toBe("No reminder");
    expect(reminderLabel(null, "push")).toBe("No reminder");
  });

  it("says the time and the way", () => {
    expect(reminderLabel(20, "push")).toBe("Every day at 8 PM, by notification");
    expect(reminderLabel(7, "email")).toBe("Every day at 7 AM, by email");
  });
});

describe("settingsRows", () => {
  const facts = {
    displayName: "Suryakant",
    targetRole: "Team Lead",
    dailyTarget: "full" as const,
    reminderHour: 20,
    reminderChannel: "push" as const,
  };

  it("shows the five rows with their current values", () => {
    expect(settingsRows(facts)).toEqual([
      { key: "name", label: "Name", value: "Suryakant" },
      { key: "job", label: "Job", value: "Team Lead" },
      { key: "target", label: "Daily target", value: "Full, about 10 minutes" },
      { key: "reminder", label: "Reminder", value: "Every day at 8 PM, by notification" },
      { key: "voice", label: "Voice notice", value: "Read it again" },
    ]);
  });

  it("says Not set rather than leaving a blank where a value goes", () => {
    const rows = settingsRows({ ...facts, displayName: null, targetRole: "   " });
    expect(rows[0].value).toBe("Not set");
    expect(rows[1].value).toBe("Not set");
  });

  it("names the light target in minutes", () => {
    expect(settingsRows({ ...facts, dailyTarget: "light" })[2].value).toBe("Light, about 5 minutes");
  });
});

describe("the two deletions say different things", () => {
  it("promises what the calls deletion keeps", () => {
    expect(DELETE_CALLS_COPY).toMatch(/path, your streak and the minutes you have used stay/);
  });

  it("promises what the account deletion keeps", () => {
    expect(DELETE_ACCOUNT_COPY).toMatch(/record of minutes used, which holds no words and no personal details/);
  });

  it("needs the word delete, exactly", () => {
    expect(canDeleteAccount("delete")).toBe(true);
    expect(canDeleteAccount("Delete")).toBe(false);
    expect(canDeleteAccount("delete ")).toBe(false);
    expect(canDeleteAccount("yes")).toBe(false);
    expect(DELETE_ACCOUNT_WORD).toBe("delete");
  });
});
