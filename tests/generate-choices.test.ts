import { describe, expect, it } from "vitest";
import {
  SKILLS,
  chooseFinaleTwist,
  chooseTheme,
  chooseTwists,
  stableHash,
  weakestSkill,
} from "@/lib/path/generate/choices";
import { TWISTS } from "@/lib/path/generate/remix";

const themes = ["new manager", "project kickoff", "budget cut", "cross-team launch"];

describe("stableHash", () => {
  it("is stable, eight hex characters, and differs between inputs", () => {
    expect(stableHash("abc")).toBe(stableHash("abc"));
    expect(stableHash("abc")).toMatch(/^[0-9a-f]{8}$/);
    expect(stableHash("abc")).not.toBe(stableHash("abd"));
  });
});

describe("chooseTheme (7.3)", () => {
  it("takes a theme that has never been used before any used one", () => {
    const chosen = chooseTheme(themes, [{ theme: "new manager", lastUsedAt: null }], "user-1");
    expect(chosen).not.toBe("new manager");
  });

  it("takes the least recently used theme", () => {
    const chosen = chooseTheme(
      themes,
      [
        { theme: "new manager", lastUsedAt: "2026-12-01T00:00:00Z" },
        { theme: "project kickoff", lastUsedAt: "2026-12-20T00:00:00Z" },
        { theme: "budget cut", lastUsedAt: "2026-12-10T00:00:00Z" },
        { theme: "cross-team launch", lastUsedAt: "2026-12-29T00:00:00Z" },
      ],
      "user-1",
    );
    expect(chosen).toBe("new manager");
  });

  it("breaks a tie the same way for the same person, every time", () => {
    const used = themes.map((theme) => ({ theme, lastUsedAt: "2026-12-20T00:00:00Z" }));
    const first = chooseTheme(themes, used, "user-1");
    const again = chooseTheme(themes, used, "user-1");
    expect(again).toBe(first);
  });

  it("does not give everyone the same order", () => {
    const used = themes.map((theme) => ({ theme, lastUsedAt: null }));
    const picks = new Set(
      ["user-1", "user-2", "user-3", "user-4", "user-5", "user-6", "user-7", "user-8"].map((seed) =>
        chooseTheme(themes, used, seed),
      ),
    );
    expect(picks.size).toBeGreaterThan(1);
  });

  it("refuses a track with no themes", () => {
    expect(() => chooseTheme([], [], "user-1")).toThrow(/at least one theme/);
  });
});

describe("chooseTwists (7.3)", () => {
  const gentle = [...TWISTS.gentle];

  it("gives two different twists", () => {
    const pair = chooseTwists(gentle, [], "floor-2");
    expect(pair).toHaveLength(2);
    expect(pair[0]).not.toBe(pair[1]);
  });

  it("never repeats the pair from the floor before", () => {
    const previous = chooseTwists(gentle, [], "floor-1");
    const next = chooseTwists(gentle, previous, "floor-2");
    expect([...next].sort()).not.toEqual([...previous].sort());
  });

  it("is the same for the same seed, so a retried request gets the same floor", () => {
    expect(chooseTwists(gentle, [], "floor-3")).toEqual(chooseTwists(gentle, [], "floor-3"));
  });

  it("refuses a list too short to make a pair", () => {
    expect(() => chooseTwists(["only one"], [], "floor-1")).toThrow(/two twists/);
  });
});

describe("chooseFinaleTwist (7.3)", () => {
  it("always comes from group B", () => {
    const twist = chooseFinaleTwist([...TWISTS.hard], "floor-1");
    expect(TWISTS.hard).toContain(twist as (typeof TWISTS.hard)[number]);
  });

  it("refuses an empty group B", () => {
    expect(() => chooseFinaleTwist([], "floor-1")).toThrow(/group B/);
  });
});

describe("weakestSkill (7.3)", () => {
  it("is the lowest rating", () => {
    expect(
      weakestSkill({
        fluency: { rating: 60, samples: 3 },
        clarity: { rating: 40, samples: 2 },
        grammar: { rating: 70, samples: 4 },
        confidence: { rating: 50, samples: 1 },
      }),
    ).toBe("clarity");
  });

  it("ignores a skill nobody has measured", () => {
    expect(
      weakestSkill({
        fluency: { rating: 60, samples: 3 },
        clarity: { rating: 0, samples: 0 },
        grammar: { rating: 70, samples: 4 },
        confidence: { rating: 55, samples: 1 },
      }),
    ).toBe("confidence");
  });

  it("has a default before anyone has made a call", () => {
    expect(weakestSkill({})).toBe("clarity");
  });

  it("breaks a tie in the plan's skill order", () => {
    const ratings = Object.fromEntries(SKILLS.map((skill) => [skill, { rating: 50, samples: 2 }]));
    expect(weakestSkill(ratings)).toBe("fluency");
  });
});
