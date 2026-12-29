import { describe, expect, it } from "vitest";
import { TOO_SHORT_MESSAGE, tooShortToReport } from "@/lib/report/generateReport";
import type { TranscriptTurn } from "@/shared/types";

const turn = (speaker: "user" | "ai", text: string, order: number): TranscriptTurn => ({
  itemId: `i${order}`,
  speaker,
  text,
  order,
});

describe("tooShortToReport", () => {
  it("is true with fewer than two user turns", () => {
    expect(tooShortToReport([])).toBe(true);
    expect(tooShortToReport([turn("ai", "Hello", 0)])).toBe(true);
    expect(tooShortToReport([turn("ai", "Hello", 0), turn("user", "Hi", 1)])).toBe(true);
  });

  it("ignores empty user turns when counting", () => {
    expect(
      tooShortToReport([turn("user", "Hi", 0), turn("user", "   ", 1), turn("ai", "Hello", 2)]),
    ).toBe(true);
  });

  it("is false once there are two real user turns", () => {
    expect(tooShortToReport([turn("user", "Hi", 0), turn("user", "I finished the page", 1)])).toBe(false);
  });

  it("names the reason the row will carry", () => {
    expect(TOO_SHORT_MESSAGE).toBe("Call too short for a report");
  });
});
