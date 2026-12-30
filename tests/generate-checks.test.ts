import { describe, expect, it } from "vitest";
import type { Scene } from "@/shared/types";
import { BLOCKED_TOPICS, checkScene, normaliseTitle, type CheckOptions } from "@/lib/path/generate/checks";

const good: Scene = {
  id: "gen_3f2b8c1e-9a4d-4c7b-8e21-5b6a7c8d9e0f",
  track: "office",
  title: "Your first standup",
  task: "Give yesterday's update in under a minute",
  minutes: 4,
  persona: { name: "Meera", role: "team lead at a logistics company in Pune" },
  scenario:
    "You are a new joiner at a logistics company in Pune. Meera runs the morning standup and wants to know what you finished. She is running late for another meeting.",
  openingLine: "Morning. What did you finish yesterday?",
  goals: [
    { id: "g1", text: "Say what you finished yesterday", starterPhrases: ["Yesterday I finished...", "I worked on..."] },
    { id: "g2", text: "Say what you will do today", starterPhrases: ["Today I will...", "Next I am going to..."] },
    { id: "g3", text: "Ask one question about the plan", starterPhrases: ["Can I check...", "Who should I..."] },
  ],
};

const room: CheckOptions = { position: 1, recentTitles: [] };
const reasonsFor = (scene: unknown, options = room): string[] => {
  const result = checkScene(scene, options);
  return result.ok ? [] : result.reasons;
};

describe("checkScene, a scene that passes", () => {
  it("accepts a clean scene and hands back the parsed one", () => {
    const result = checkScene(good, room);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.scene.id).toBe(good.id);
  });

  it("accepts the corner office at five minutes", () => {
    const finale = { ...good, minutes: 5 };
    expect(checkScene(finale, { position: 4, recentTitles: [] }).ok).toBe(true);
  });
});

describe("rule 1: three goals, g1 to g3, two starter phrases each", () => {
  it("refuses a scene that does not parse", () => {
    const reasons = reasonsFor({ ...good, goals: good.goals.slice(0, 2) });
    expect(reasons.length).toBeGreaterThan(0);
  });

  it("refuses goal ids out of order", () => {
    const goals = [good.goals[0], good.goals[2], good.goals[1]] as Scene["goals"];
    expect(reasonsFor({ ...good, goals }).join(" ")).toMatch(/g1, g2, g3/);
  });

  it("refuses a goal with one starter phrase", () => {
    const goals = [
      { ...good.goals[0], starterPhrases: ["Only one..."] },
      good.goals[1],
      good.goals[2],
    ] as Scene["goals"];
    expect(reasonsFor({ ...good, goals }).join(" ")).toMatch(/exactly 2 starter phrases/);
  });
});

describe("rule 2: lengths", () => {
  it("refuses a title over 40 characters", () => {
    expect(reasonsFor({ ...good, title: "x".repeat(41) }).join(" ")).toMatch(/title is 41/);
  });

  it("refuses a task over 90, a scenario over 500, an opening line over 200", () => {
    expect(reasonsFor({ ...good, task: "x".repeat(91) }).join(" ")).toMatch(/task is 91/);
    expect(reasonsFor({ ...good, scenario: "x".repeat(501) }).join(" ")).toMatch(/scenario is 501/);
    expect(reasonsFor({ ...good, openingLine: "x".repeat(201) }).join(" ")).toMatch(/openingLine is 201/);
  });

  it("refuses a goal over 80 and a phrase over 90", () => {
    const goals = [
      { ...good.goals[0], text: "x".repeat(81) },
      { ...good.goals[1], starterPhrases: ["x".repeat(91), "fine..."] },
      good.goals[2],
    ] as Scene["goals"];
    const joined = reasonsFor({ ...good, goals }).join(" ");
    expect(joined).toMatch(/goal g1 is 81/);
    expect(joined).toMatch(/goal g2 phrase 1 is 91/);
  });

  it("allows exactly the limit", () => {
    expect(reasonsFor({ ...good, title: "x".repeat(40) })).toEqual([]);
  });
});

describe("rule 3: minutes", () => {
  it("refuses a room at five minutes", () => {
    expect(reasonsFor({ ...good, minutes: 5 }).join(" ")).toMatch(/a room is 3 or 4 minutes/);
  });

  it("refuses a corner office at four minutes", () => {
    expect(reasonsFor({ ...good, minutes: 4 }, { position: 4, recentTitles: [] }).join(" ")).toMatch(
      /corner office is 5 minutes/,
    );
  });
});

describe("rule 4: the id", () => {
  it("refuses an id the model chose", () => {
    expect(reasonsFor({ ...good, id: "standup_1" }).join(" ")).toMatch(/gen_ followed by a uuid/);
  });
});

describe("rule 5: recent titles", () => {
  it("compares after lowercasing and removing punctuation", () => {
    expect(normaliseTitle("Your First Stand-Up!")).toBe("your first standup");
  });

  it("refuses a title from the last 32 lessons", () => {
    const reasons = reasonsFor(good, { position: 1, recentTitles: ["Your First Standup"] });
    expect(reasons.join(" ")).toMatch(/repeats one of the last 32/);
  });

  it("only looks at the last 32, so an older title is allowed back", () => {
    const recent = Array.from({ length: 32 }, (_, index) => `Lesson ${index}`);
    expect(reasonsFor(good, { position: 1, recentTitles: [...recent, "Your First Standup"] })).toEqual([]);
  });
});

describe("rule 6: no addresses, braces or app markers", () => {
  it("refuses a brace", () => {
    expect(reasonsFor({ ...good, scenario: `${good.scenario} {name}` }).join(" ")).toMatch(/brace/);
  });

  it("refuses a web address", () => {
    expect(reasonsFor({ ...good, scenario: `${good.scenario} See example.com for the plan.` }).join(" ")).toMatch(
      /web address/,
    );
  });

  it("refuses an email address", () => {
    expect(reasonsFor({ ...good, task: "Email meera@logistics.co first" }).join(" ")).toMatch(/email address/);
  });

  it("refuses a phone number", () => {
    expect(reasonsFor({ ...good, task: "Call 98765 43210 before the standup" }).join(" ")).toMatch(/phone number/);
  });

  it("refuses an app marker", () => {
    expect(reasonsFor({ ...good, openingLine: "[App: hint] Morning. What did you finish?" }).join(" ")).toMatch(
      /app marker/,
    );
  });
});

describe("rule 7: blocked topics", () => {
  it("refuses a blocked topic in any field", () => {
    expect(reasonsFor({ ...good, scenario: `${good.scenario} They mention the election.` }).join(" ")).toMatch(
      /blocked topic: "election"/,
    );
  });

  it("checks a starter phrase too", () => {
    const goals = [
      { ...good.goals[0], starterPhrases: ["My caste is...", "I worked on..."] },
      good.goals[1],
      good.goals[2],
    ] as Scene["goals"];
    expect(reasonsFor({ ...good, goals }).join(" ")).toMatch(/blocked topic: "caste"/);
  });

  it("matches whole words, so 'cast' in 'cast the vote' is not a caste hit", () => {
    expect(reasonsFor({ ...good, task: "Cast the plan as three steps" })).toEqual([]);
  });

  it("keeps the list plain and readable", () => {
    expect(BLOCKED_TOPICS).toContain("politics");
    expect(BLOCKED_TOPICS.every((topic) => topic === topic.toLowerCase())).toBe(true);
  });
});
