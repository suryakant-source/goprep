import { describe, expect, it } from "vitest";
import type { CallReport } from "@/shared/schemas";
import {
  MAX_BUILD_WORDS,
  WARMUP_SIZE,
  buildTiles,
  cardTypeFor,
  cardsFromReport,
  chooseOptions,
  nextDay,
  warmupSet,
} from "@/lib/cards/build";

const report: CallReport = {
  goals: [{ goalId: "g1", met: true, evidence: "I led the standup." }],
  fixes: [
    { said: "I am having 3 year experience", better: "I have three years of experience", why: "Use have for experience." },
    { said: "Myself Suryakant", better: "I'm Suryakant", why: "Myself is not how you start." },
    { said: "I will revert back", better: "I'll get back to you", why: "Revert back repeats itself." },
    { said: "a fourth fix", better: "not kept", why: "only three are kept" },
  ],
  phrases: [
    { phrase: "Could you give me a moment to check?", whenToUse: "When you need a second." },
    { phrase: "Let me confirm that for you.", whenToUse: "When a detail matters." },
    { phrase: "not kept", whenToUse: "only two are kept" },
  ],
  scores: { fluency: 4, clarity: 3, grammar: 3, confidence: 4 },
  summary: "You stayed calm. Work on the past tense.",
};

describe("nextDay", () => {
  it("moves a day forward", () => {
    expect(nextDay("2026-12-30")).toBe("2026-12-31");
  });

  it("crosses a month and a year", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2027-02-28")).toBe("2027-03-01");
  });

  it("handles a leap day", () => {
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
    expect(nextDay("2028-02-29")).toBe("2028-03-01");
  });
});

describe("cardsFromReport", () => {
  it("keeps three fixes and two phrases, all due the next day", () => {
    const cards = cardsFromReport(report, "2026-12-30");
    expect(cards.filter((card) => card.kind === "fix")).toHaveLength(3);
    expect(cards.filter((card) => card.kind === "phrase")).toHaveLength(2);
    expect(cards.every((card) => card.dueOn === "2026-12-31")).toBe(true);
    expect(cards.every((card) => card.box === 0)).toBe(true);
  });

  it("puts what they said on the front of a fix and the better version on the back", () => {
    const fix = cardsFromReport(report, "2026-12-30")[0];
    expect(fix.kind).toBe("fix");
    expect(fix.prompt).toBe("I am having 3 year experience");
    expect(fix.answer).toBe("I have three years of experience");
    expect(fix.why).toBe("Use have for experience.");
  });

  it("puts when to use it on the front of a phrase and the phrase on the back", () => {
    const phrase = cardsFromReport(report, "2026-12-30").find((card) => card.kind === "phrase");
    expect(phrase?.prompt).toBe("When you need a second.");
    expect(phrase?.answer).toBe("Could you give me a moment to check?");
  });

  it("drops a repeated answer instead of failing the insert", () => {
    const repeated: CallReport = {
      ...report,
      fixes: [
        { said: "one", better: "Same answer", why: "a" },
        { said: "two", better: "same answer", why: "b" },
      ],
      phrases: [],
    };
    expect(cardsFromReport(repeated, "2026-12-30")).toHaveLength(1);
  });

  it("drops a card with nothing on one side", () => {
    const empty: CallReport = { ...report, fixes: [{ said: "  ", better: "x", why: "" }], phrases: [] };
    expect(cardsFromReport(empty, "2026-12-30")).toHaveLength(0);
  });
});

describe("cardTypeFor", () => {
  it("chooses at box 0 and 1", () => {
    expect(cardTypeFor(0, "I have three years of experience")).toBe("choose");
    expect(cardTypeFor(1, "I have three years of experience")).toBe("choose");
  });

  it("builds at box 2 and 3 when the answer is short enough", () => {
    expect(cardTypeFor(2, "I have three years of experience")).toBe("build");
    expect(cardTypeFor(3, "I have three years of experience")).toBe("build");
  });

  it("falls back to choose when the answer is longer than twelve words", () => {
    const long = Array.from({ length: MAX_BUILD_WORDS + 1 }, (_, index) => `word${index}`).join(" ");
    expect(cardTypeFor(2, long)).toBe("choose");
    const atLimit = Array.from({ length: MAX_BUILD_WORDS }, (_, index) => `word${index}`).join(" ");
    expect(cardTypeFor(2, atLimit)).toBe("build");
  });

  it("says it out loud at box 4 and 5, and is learned at 6", () => {
    expect(cardTypeFor(4, "I have three years of experience")).toBe("say");
    expect(cardTypeFor(5, "I have three years of experience")).toBe("say");
    expect(cardTypeFor(6, "I have three years of experience")).toBeNull();
  });

  it("refuses a box outside 0 to 6", () => {
    expect(() => cardTypeFor(7, "x")).toThrow(/box/);
  });
});

describe("chooseOptions", () => {
  const card = { prompt: "I am having 3 year experience", answer: "I have three years of experience" };

  it("offers the better version and what they said, exactly once each", () => {
    const options = chooseOptions(card, () => 0.1);
    expect(options.map((option) => option.text).sort()).toEqual([card.prompt, card.answer].sort());
    expect(options.filter((option) => option.correct)).toHaveLength(1);
    expect(options.find((option) => option.correct)?.text).toBe(card.answer);
  });

  it("can put the wrong one first, so position never gives it away", () => {
    expect(chooseOptions(card, () => 0.9)[0].correct).toBe(false);
    expect(chooseOptions(card, () => 0.1)[0].correct).toBe(true);
  });
});

describe("buildTiles", () => {
  it("splits the answer into words in order", () => {
    expect(buildTiles("I have  three years ")).toEqual(["I", "have", "three", "years"]);
  });
});

describe("warmupSet", () => {
  const due = (id: string, dueOn: string, box = 0) => ({
    id,
    kind: "fix" as const,
    prompt: `said ${id}`,
    answer: `better ${id}`,
    why: "",
    box,
    dueOn,
  });

  it("takes due cards oldest first, five at most", () => {
    const cards = [
      due("c", "2026-12-31"),
      due("a", "2026-12-29"),
      due("e", "2027-01-02"),
      due("b", "2026-12-30"),
      due("d", "2027-01-01"),
      due("f", "2027-01-03"),
    ];
    const set = warmupSet(cards, []);
    expect(set.map((card) => card.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(set).toHaveLength(WARMUP_SIZE);
  });

  it("tops up with unsaved phrase cards from the next room", () => {
    const set = warmupSet([due("a", "2026-12-29")], ["Could you give me a moment?", "Let me confirm that."]);
    expect(set).toHaveLength(3);
    expect(set[0].id).toBe("a");
    expect(set.slice(1).every((card) => card.id === null)).toBe(true);
    expect(set[1].answer).toBe("Could you give me a moment?");
  });

  it("never adds a filler past five", () => {
    const starters = ["one", "two", "three", "four", "five", "six"];
    expect(warmupSet([], starters)).toHaveLength(WARMUP_SIZE);
  });

  it("leaves learned cards out", () => {
    const set = warmupSet([due("a", "2026-12-29", 6), due("b", "2026-12-30")], []);
    expect(set.map((card) => card.id)).toEqual(["b"]);
  });
});
