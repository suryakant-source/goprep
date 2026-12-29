import { describe, expect, it } from "vitest";
import type { TranscriptTurn } from "@/shared/types";
import {
  computeMetrics,
  countFillers,
  countWords,
  findSlips,
  SLIP_RULES,
} from "@/lib/metrics";

function turn(order: number, speaker: "user" | "ai", text: string): TranscriptTurn {
  return { itemId: `item_${order}`, speaker, text, order };
}

describe("word counting", () => {
  it("counts lower-cased tokens that contain a letter", () => {
    expect(countWords("I am, um, ready.")).toBe(4);
  });

  it("drops tokens without letters", () => {
    expect(countWords("123 456 ! --")).toBe(0);
  });
});

describe("pace", () => {
  it("is null while the user has spoken for under 20 seconds", () => {
    const metrics = computeMetrics([turn(0, "user", "hello there")], 19_999);
    expect(metrics.wordsPerMinute).toBeNull();
  });

  it("is words per minute once there is enough speech", () => {
    const text = Array.from({ length: 120 }, () => "word").join(" ");
    const metrics = computeMetrics([turn(0, "user", text)], 60_000);
    expect(metrics.wordsPerMinute).toBe(120);
  });
});

describe("fillers", () => {
  it("counts a multi-word filler as one", () => {
    expect(countFillers("you know, it is fine").total).toBe(1);
  });

  it("counts several fillers in one sentence", () => {
    const { total } = countFillers("You know, I mean, it is basically fine");
    expect(total).toBe(3);
  });

  it("does not count 'like', which the plan's conditional rule left out", () => {
    expect(countFillers("It was like very good").total).toBe(0);
  });

  it("reports fillers per 100 words to one decimal place", () => {
    const text = `${Array.from({ length: 50 }, () => "word").join(" ")} um um um`;
    const metrics = computeMetrics([turn(0, "user", text)], 60_000);
    expect(metrics.userWords).toBe(53);
    expect(metrics.fillersPer100Words).toBe(5.7);
  });

  it("keeps the top 3 fillers by count", () => {
    const metrics = computeMetrics(
      [turn(0, "user", "um um um actually actually basically")],
      60_000,
    );
    expect(metrics.topFillers).toEqual([
      { word: "um", count: 3 },
      { word: "actually", count: 2 },
      { word: "basically", count: 1 },
    ]);
  });
});

describe("Indian-English slips", () => {
  const examples: Record<string, { wrong: string; right: string }> = {
    passed_out: {
      wrong: "I passed out from Anna University in 2023.",
      right: "I graduated from Anna University in 2023.",
    },
    am_having: {
      wrong: "I am having two years of experience.",
      right: "I have two years of experience.",
    },
    working_since: {
      wrong: "I am working here since 2021.",
      right: "I have been working here since 2021.",
    },
    doubt_question: {
      wrong: "I have a doubt about the salary.",
      right: "I have a question about the salary.",
    },
    do_the_needful: {
      wrong: "Please do the needful.",
      right: "Please send the report by Friday.",
    },
    revert_back: {
      wrong: "I will revert back to you.",
      right: "I will get back to you.",
    },
    only_trailing: {
      wrong: "I am from Bhubaneswar only.",
      right: "I am from Bhubaneswar.",
    },
    hundred_percent: {
      wrong: "I will give my 100 percent.",
      right: "I will do my best.",
    },
    sorry_english: {
      wrong: "My English is not good.",
      right: "Let me put that another way.",
    },
  };

  it("covers every rule in the list", () => {
    expect(Object.keys(examples).sort()).toEqual(SLIP_RULES.map((rule) => rule.ruleId).sort());
  });

  for (const rule of SLIP_RULES) {
    it(`matches its example and not a correct sentence (${rule.ruleId})`, () => {
      const { wrong, right } = examples[rule.ruleId];
      const matched = findSlips([turn(0, "user", wrong)]);
      expect(matched.map((slip) => slip.ruleId)).toContain(rule.ruleId);
      expect(matched[0].said).toBe(wrong);
      expect(findSlips([turn(0, "user", right)])).toHaveLength(0);
    });
  }

  it("reports each matched sentence once per rule", () => {
    const text = "I have a doubt. I have a doubt.";
    const slips = findSlips([turn(0, "user", text)]);
    expect(slips).toHaveLength(1);
  });

  it("stops at five slips in total", () => {
    const transcript = [
      turn(0, "user", "I have a doubt."),
      turn(1, "user", "Please do the needful."),
      turn(2, "user", "I will revert back to you."),
      turn(3, "user", "I am from Bhubaneswar only."),
      turn(4, "user", "I will give my 100 percent."),
      turn(5, "user", "My English is not good."),
      turn(6, "user", "I passed out from Anna University."),
    ];
    expect(findSlips(transcript)).toHaveLength(5);
  });

  it("ignores the AI's turns", () => {
    const slips = findSlips([turn(0, "ai", "Please do the needful.")]);
    expect(slips).toHaveLength(0);
  });
});
