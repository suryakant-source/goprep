import { describe, expect, it } from "vitest";
import {
  addDays,
  dayComplete,
  daysLitLine,
  litCount,
  milestoneFor,
  mondayOf,
  restDaysReady,
  restReadyLine,
  weekStrip,
  welcomeBack,
} from "@/lib/today/week";

describe("dates", () => {
  it("adds days across a month end", () => {
    expect(addDays("2026-12-30", 2)).toBe("2027-01-01");
    expect(addDays("2026-12-30", -1)).toBe("2026-12-29");
  });

  it("finds the Monday of the week, including on a Sunday", () => {
    // 30 December 2026 is a Wednesday.
    expect(mondayOf("2026-12-30")).toBe("2026-12-28");
    // 3 January 2027 is a Sunday: its week starts on 28 December.
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
  });
});

describe("weekStrip (10.3)", () => {
  const today = "2026-12-30"; // Wednesday

  it("is seven windows, Monday to Sunday", () => {
    const strip = weekStrip({ today, litDays: [], restDays: [] });
    expect(strip.map((day) => day.weekday)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(strip[0].date).toBe("2026-12-28");
    expect(strip[6].date).toBe("2027-01-03");
  });

  it("marks lit days, a used rest day, today and the days still to come", () => {
    const strip = weekStrip({
      today,
      litDays: ["2026-12-28", "2026-12-29"],
      restDays: ["2026-12-27"],
    });
    expect(strip.map((day) => day.mark)).toEqual(["lit", "lit", "today", "future", "future", "future", "future"]);
  });

  it("marks a day that has gone by with neither as missed", () => {
    const strip = weekStrip({ today: "2027-01-03", litDays: ["2026-12-30"], restDays: ["2026-12-28"] });
    expect(strip.map((day) => day.mark)).toEqual(["rest", "missed", "lit", "missed", "missed", "missed", "today"]);
  });

  it("counts only lit days", () => {
    const strip = weekStrip({ today, litDays: ["2026-12-28", "2026-12-29"], restDays: ["2026-12-27"] });
    expect(litCount(strip)).toBe(2);
  });
});

describe("rest days (5.3)", () => {
  it("starts with one", () => {
    expect(restDaysReady(0, 0)).toBe(1);
    expect(restDaysReady(6, 0)).toBe(1);
  });

  it("adds one every seventh day in a row, up to two", () => {
    expect(restDaysReady(7, 0)).toBe(2);
    expect(restDaysReady(14, 0)).toBe(2);
  });

  it("counts the ones already used, and never goes below zero", () => {
    expect(restDaysReady(7, 1)).toBe(1);
    expect(restDaysReady(7, 2)).toBe(0);
    expect(restDaysReady(0, 1)).toBe(0);
  });
});

describe("the lines", () => {
  it("says days lit", () => {
    expect(daysLitLine(6)).toBe("6 days lit");
    expect(daysLitLine(1)).toBe("1 day lit");
  });

  it("says rest days ready", () => {
    expect(restReadyLine(1)).toBe("1 rest day ready");
    expect(restReadyLine(2)).toBe("2 rest days ready");
    expect(restReadyLine(0)).toBe("No rest days left");
  });

  it("never blames after a break", () => {
    expect(welcomeBack(12)).toBe("Welcome back. Your longest run is 12 days. Today starts a new one.");
    expect(welcomeBack(1)).toBe("Welcome back. Your longest run is 1 day. Today starts a new one.");
  });
});

describe("milestones (10.8)", () => {
  it("marks days 1, 3, 7, 14 and 30", () => {
    for (const day of [1, 3, 7, 14, 30]) expect(milestoneFor(day)).toBe(day);
  });

  it("marks every fiftieth day after thirty", () => {
    expect(milestoneFor(80)).toBe(80);
    expect(milestoneFor(130)).toBe(130);
    expect(milestoneFor(81)).toBeNull();
    expect(milestoneFor(2)).toBeNull();
  });
});

describe("dayComplete (10.8)", () => {
  const base = {
    today: "2026-12-30",
    litDays: ["2026-12-28", "2026-12-29"],
    restDays: [],
    score: 72,
    nextRoomTitle: "Explain a Delay",
    dayInRun: 3,
    longestRun: 3,
  };

  it("carries the days lit, the score and tomorrow's room", () => {
    const view = dayComplete(base);
    expect(view.daysLit).toBe("2 days lit");
    expect(view.score).toBe(72);
    expect(view.tomorrow).toBe("Tomorrow: Explain a Delay");
    expect(view.milestone).toBe(3);
    expect(view.welcomeBack).toBeNull();
  });

  it("has no score when the day was lit without a scored call", () => {
    expect(dayComplete({ ...base, score: null }).score).toBeNull();
  });

  it("says the next building is being built when this one is finished", () => {
    expect(dayComplete({ ...base, buildingFinished: true }).tomorrow).toBe(
      "Tomorrow: your next building is being built",
    );
  });

  it("adds the welcome back line only when the run just started again", () => {
    expect(dayComplete({ ...base, runJustRestarted: true, longestRun: 12 }).welcomeBack).toBe(
      "Welcome back. Your longest run is 12 days. Today starts a new one.",
    );
  });
});
