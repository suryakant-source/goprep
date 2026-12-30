import { describe, expect, it } from "vitest";
import { fillerScore, isScorable, paceScore, scoreBand, scoreCall, SCORE_VERSION } from "@/lib/scoring/scoreCall";

describe("the worked example from the plan", () => {
  it("scores 2 goals, 3/4/3/3 and 104 words a minute as 65", () => {
    const result = scoreCall({
      goalsMet: 2,
      rubric: { fluency: 3, clarity: 4, grammar: 3, confidence: 3 },
      wordsPerMinute: 104,
      fillersPer100Words: 5,
    });
    expect(result).toEqual({
      score: 65,
      parts: { task: 67, language: 56, delivery: 80 },
      skills: { fluency: 50, clarity: 75, grammar: 50, confidence: 50 },
      stars: 2,
    });
  });
});

describe("the ends of the scale", () => {
  it("gives 100 for everything right", () => {
    const result = scoreCall({
      goalsMet: 3,
      rubric: { fluency: 5, clarity: 5, grammar: 5, confidence: 5 },
      wordsPerMinute: 140,
      fillersPer100Words: 0,
    });
    expect(result.score).toBe(100);
    expect(result.stars).toBe(3);
  });

  it("gives 0 for everything wrong", () => {
    const result = scoreCall({
      goalsMet: 0,
      rubric: { fluency: 1, clarity: 1, grammar: 1, confidence: 1 },
      wordsPerMinute: 50,
      fillersPer100Words: 12,
    });
    expect(result.score).toBe(0);
    expect(result.stars).toBe(0);
  });

  it("holds a rubric score and a goal count inside their range", () => {
    const result = scoreCall({
      goalsMet: 7,
      rubric: { fluency: 9, clarity: -2, grammar: 5, confidence: 0 },
      wordsPerMinute: null,
      fillersPer100Words: null,
    });
    expect(result.stars).toBe(3);
    expect(result.skills).toEqual({ fluency: 100, clarity: 0, grammar: 100, confidence: 0 });
  });
});

describe("what can be measured", () => {
  it("uses pace alone when fillers are not reliable", () => {
    const result = scoreCall({
      goalsMet: 2,
      rubric: { fluency: 3, clarity: 3, grammar: 3, confidence: 3 },
      wordsPerMinute: 140,
      fillersPer100Words: null,
    });
    expect(result.parts.delivery).toBe(100);
  });

  it("gives task and language half each when neither can be measured", () => {
    const result = scoreCall({
      goalsMet: 3,
      rubric: { fluency: 5, clarity: 5, grammar: 5, confidence: 5 },
      wordsPerMinute: null,
      fillersPer100Words: null,
    });
    expect(result.parts.delivery).toBeNull();
    expect(result.score).toBe(100);
  });
});

describe("pace", () => {
  it("is full marks between 110 and 160 and falls either side", () => {
    expect(paceScore(110)).toBe(100);
    expect(paceScore(160)).toBe(100);
    expect(paceScore(50)).toBe(0);
    expect(paceScore(230)).toBe(0);
    expect(paceScore(80)).toBe(50);
  });
});

describe("fillers", () => {
  it("is full marks at two per hundred and zero at twelve", () => {
    expect(fillerScore(2)).toBe(100);
    expect(fillerScore(12)).toBe(0);
    expect(fillerScore(7)).toBe(50);
  });
});

describe("when a call is scorable", () => {
  it("needs a minute, four user turns and forty words", () => {
    expect(isScorable({ durationSec: 60, userTurns: 4, userWords: 40 })).toBe(true);
    expect(isScorable({ durationSec: 59, userTurns: 4, userWords: 40 })).toBe(false);
    expect(isScorable({ durationSec: 60, userTurns: 3, userWords: 40 })).toBe(false);
    expect(isScorable({ durationSec: 60, userTurns: 4, userWords: 39 })).toBe(false);
  });
});

describe("the band", () => {
  it("names the four bands and never a CEFR level", () => {
    expect(scoreBand(0)).toBe("Getting started");
    expect(scoreBand(39)).toBe("Getting started");
    expect(scoreBand(40)).toBe("Building");
    expect(scoreBand(60)).toBe("Clear");
    expect(scoreBand(80)).toBe("Strong");
    expect(scoreBand(100)).toBe("Strong");
  });
});

describe("the version", () => {
  it("is stored with every score", () => {
    expect(SCORE_VERSION).toBe(1);
  });
});
