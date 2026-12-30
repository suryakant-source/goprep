import { describe, expect, it } from "vitest";
import {
  TREND_MIN_CALLS,
  monthGrid,
  monthLeadingBlanks,
  scoreTrend,
  skillBars,
  totalLines,
} from "@/lib/progress/view";

const today = "2026-12-30";

describe("scoreTrend (10.10)", () => {
  it("is thirty days ending today, with gaps on days without a call", () => {
    const trend = scoreTrend([{ day: "2026-12-30", score: 72 }], today);
    expect(trend.points).toHaveLength(30);
    expect(trend.points[0].day).toBe("2026-12-01");
    expect(trend.points[29]).toMatchObject({ day: "2026-12-30", score: 72 });
    expect(trend.points[28].score).toBeNull();
  });

  it("keeps the best score of a day rather than averaging two calls into a third", () => {
    const trend = scoreTrend(
      [
        { day: "2026-12-29", score: 60 },
        { day: "2026-12-29", score: 80 },
      ],
      today,
    );
    expect(trend.points[28].score).toBe(80);
  });

  it("leaves calls outside the window out of the line", () => {
    const trend = scoreTrend([{ day: "2026-11-01", score: 90 }], today);
    expect(trend.points.every((point) => point.score === null)).toBe(true);
  });

  it("says how many more calls until the trend shows", () => {
    const trend = scoreTrend(
      [
        { day: "2026-12-28", score: 60 },
        { day: "2026-12-29", score: 70 },
      ],
      today,
    );
    expect(trend.needsMore).toBe(TREND_MIN_CALLS - 2);
    expect(trend.average).toBeNull();
    expect(trend.note).toBe("After 3 more calls you'll see your trend.");
  });

  it("averages the last five calls, rounded", () => {
    const calls = [
      { day: "2026-12-30", score: 80 },
      { day: "2026-12-29", score: 70 },
      { day: "2026-12-28", score: 60 },
      { day: "2026-12-27", score: 75 },
      { day: "2026-12-26", score: 81 },
      { day: "2026-12-20", score: 10 },
    ];
    const trend = scoreTrend(calls, today);
    expect(trend.average).toBe(73);
    expect(trend.needsMore).toBeNull();
    expect(trend.note).toBe("5 call average: 73");
  });
});

describe("skillBars (10.10)", () => {
  it("names the weakest measured skill in one sentence", () => {
    const { bars, sentence } = skillBars({
      fluency: { rating: 62, samples: 4 },
      clarity: { rating: 48, samples: 3 },
      grammar: { rating: 40, samples: 5 },
      confidence: { rating: 70, samples: 2 },
    });
    expect(sentence).toBe("Grammar needs the most work. Your next rooms use it more.");
    expect(bars.find((bar) => bar.weakest)?.skill).toBe("grammar");
    expect(bars.filter((bar) => bar.weakest)).toHaveLength(1);
  });

  it("has no sentence before any skill is measured", () => {
    const { sentence, bars } = skillBars({});
    expect(sentence).toBeNull();
    expect(bars).toHaveLength(4);
    expect(bars.every((bar) => !bar.weakest)).toBe(true);
  });

  it("ignores a skill with no samples when picking the weakest", () => {
    const { bars } = skillBars({
      fluency: { rating: 60, samples: 2 },
      grammar: { rating: 0, samples: 0 },
    });
    expect(bars.find((bar) => bar.weakest)?.skill).toBe("fluency");
  });
});

describe("monthGrid (10.10)", () => {
  it("has one window per day of the month", () => {
    expect(monthGrid({ month: "2026-12", today, litDays: [] })).toHaveLength(31);
    expect(monthGrid({ month: "2027-02", today, litDays: [] })).toHaveLength(28);
    expect(monthGrid({ month: "2028-02", today, litDays: [] })).toHaveLength(29);
  });

  it("marks lit days, today, and days gone by without practice", () => {
    const grid = monthGrid({ month: "2026-12", today, litDays: ["2026-12-28", "2026-12-29"] });
    expect(grid[27]).toMatchObject({ day: 28, lit: true, missed: false });
    expect(grid[29]).toMatchObject({ day: 30, today: true, lit: false });
    expect(grid[0]).toMatchObject({ day: 1, missed: true });
    expect(grid[30]).toMatchObject({ day: 31, missed: false, today: false });
  });

  it("says how many blanks to draw before the first day", () => {
    // 1 December 2026 is a Tuesday, so one blank for Monday.
    expect(monthLeadingBlanks("2026-12")).toBe(1);
    // 1 November 2026 is a Sunday, so six blanks.
    expect(monthLeadingBlanks("2026-11")).toBe(6);
    // 1 February 2027 is a Monday, so none.
    expect(monthLeadingBlanks("2027-02")).toBe(0);
  });
});

describe("totalLines (10.10)", () => {
  it("gives the four totals", () => {
    expect(totalLines({ calls: 12, minutesSpoken: 47.4, phrasesLearned: 9, longestRun: 1 })).toEqual([
      { label: "Calls", value: "12" },
      { label: "Minutes spoken", value: "47" },
      { label: "Phrases learned", value: "9" },
      { label: "Longest run", value: "1 day" },
    ]);
    expect(totalLines({ calls: 0, minutesSpoken: 0, phrasesLearned: 0, longestRun: 12 })[3].value).toBe("12 days");
  });
});
