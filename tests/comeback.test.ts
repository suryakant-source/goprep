import { describe, expect, it } from "vitest";
import { comebackView, missedDaysBetween } from "@/lib/today/comeback";

const facts = (lastDay: string | null, litDays: string[], today = "2026-12-31") => ({ today, lastDay, litDays });

describe("counting the gap", () => {
  it("counts nothing when yesterday counted", () => {
    expect(missedDaysBetween(facts("2026-12-30", ["2026-12-30"]))).toBe(0);
    expect(comebackView(facts("2026-12-30", ["2026-12-30"])).show).toBe(false);
  });

  it("counts nothing for someone who has never practised", () => {
    expect(comebackView(facts(null, [])).show).toBe(false);
  });

  it("counts nothing when today already counted", () => {
    expect(missedDaysBetween(facts("2026-12-31", ["2026-12-31"]))).toBe(0);
  });

  it("counts one missed day", () => {
    expect(missedDaysBetween(facts("2026-12-29", ["2026-12-29"]))).toBe(1);
  });

  it("counts a run of missed days", () => {
    expect(missedDaysBetween(facts("2026-12-24", ["2026-12-24"]))).toBe(6);
  });

  it("does not count a day in the middle that did count", () => {
    expect(missedDaysBetween(facts("2026-12-27", ["2026-12-27", "2026-12-29"]))).toBe(2);
  });

  it("ignores a future day in the list", () => {
    expect(missedDaysBetween(facts("2026-12-29", ["2026-12-29", "2027-01-04"]))).toBe(1);
  });
});

describe("what it says", () => {
  it("names one missed day without scolding", () => {
    const view = comebackView(facts("2026-12-29", ["2026-12-29"]));
    expect(view.show).toBe(true);
    expect(view.headline).toBe("Yesterday went quiet");
    expect(view.line).toContain("starts the run again");
    expect(view.line).not.toMatch(/lost|lose|fail|broke/i);
  });

  it("names a longer gap and says nothing is lost", () => {
    const view = comebackView(facts("2026-12-20", ["2026-12-20"]));
    expect(view.headline).toBe("You missed 10 days");
    expect(view.line).toContain("Nothing is lost");
  });
});
