import { describe, expect, it } from "vitest";
import type { PhraseCard } from "@/lib/cards/phrases";
import { daysBetween, dueText, groupOf, phraseCounts, phraseList } from "@/lib/cards/phrases";

const cards: PhraseCard[] = [
  {
    id: "1",
    kind: "fix",
    prompt: "I am having 3 year experience",
    answer: "I have three years of experience",
    box: 1,
    dueOn: "2027-01-02",
  },
  {
    id: "2",
    kind: "phrase",
    prompt: "When you need a second to check",
    answer: "Could you give me a moment?",
    box: 0,
    dueOn: "2027-01-01",
  },
  {
    id: "3",
    kind: "phrase",
    prompt: "When a detail matters",
    answer: "Let me confirm that for you.",
    box: 6,
    dueOn: null,
  },
];

const today = "2026-12-30";

describe("daysBetween", () => {
  it("counts whole days across a month end", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-12-30", "2026-12-30")).toBe(0);
    expect(daysBetween("2026-12-30", "2026-12-25")).toBe(-5);
  });
});

describe("dueText", () => {
  it("says back in N days, tomorrow, due today or learned", () => {
    expect(dueText({ box: 1, dueOn: "2027-01-02" }, today)).toBe("back in 3 days");
    expect(dueText({ box: 1, dueOn: "2026-12-31" }, today)).toBe("back tomorrow");
    expect(dueText({ box: 1, dueOn: "2026-12-30" }, today)).toBe("due today");
    expect(dueText({ box: 1, dueOn: "2026-12-28" }, today)).toBe("due today");
    expect(dueText({ box: 6, dueOn: null }, today)).toBe("learned");
    expect(dueText({ box: 2, dueOn: null }, today)).toBe("learned");
  });
});

describe("groupOf", () => {
  it("puts a fix in To fix and a phrase in To keep", () => {
    expect(groupOf("fix")).toBe("to-fix");
    expect(groupOf("phrase")).toBe("to-keep");
  });
});

describe("phraseList", () => {
  it("lists every card with its text and its detail", () => {
    const items = phraseList(cards, { today });
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      text: "I have three years of experience",
      detail: "I am having 3 year experience",
      group: "to-fix",
      due: "back in 3 days",
    });
    expect(items[2]).toMatchObject({ due: "learned", learned: true });
  });

  it("filters by chip", () => {
    expect(phraseList(cards, { today, filter: "to-fix" })).toHaveLength(1);
    expect(phraseList(cards, { today, filter: "to-keep" })).toHaveLength(2);
    expect(phraseList(cards, { today, filter: "all" })).toHaveLength(3);
  });

  it("searches the phrase and the note under it, without caring about case", () => {
    expect(phraseList(cards, { today, query: "moment" })).toHaveLength(1);
    expect(phraseList(cards, { today, query: "DETAIL" })).toHaveLength(1);
    expect(phraseList(cards, { today, query: "  " })).toHaveLength(3);
    expect(phraseList(cards, { today, query: "nothing here" })).toHaveLength(0);
  });

  it("combines the chip and the search box", () => {
    expect(phraseList(cards, { today, filter: "to-keep", query: "moment" })).toHaveLength(1);
    expect(phraseList(cards, { today, filter: "to-fix", query: "moment" })).toHaveLength(0);
  });

  it("keeps learned cards on the list", () => {
    const items = phraseList(cards, { today, query: "confirm" });
    expect(items).toHaveLength(1);
    expect(items[0].due).toBe("learned");
  });
});

describe("phraseCounts", () => {
  it("counts each chip", () => {
    expect(phraseCounts(cards)).toEqual({ all: 3, "to-fix": 1, "to-keep": 2 });
  });
});
