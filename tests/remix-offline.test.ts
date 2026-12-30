import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scene } from "@/shared/types";
import { MAX_DIFFICULTY, TWISTS, harder, remixScene, remixSource } from "@/lib/path/generate/remix";

const scene: Scene = {
  id: "office_team_intro",
  track: "office",
  title: "Introduce yourself to the team",
  task: "Say who you are and what you do",
  minutes: 3,
  persona: { name: "Arjun", role: "your manager at a logistics company in Pune" },
  scenario: "It is your first morning. Arjun introduces you to the team and asks you to say a few words.",
  openingLine: "Everyone, this is our new teammate. Tell us about yourself?",
  goals: [
    { id: "g1", text: "Say your name and role", starterPhrases: ["I am...", "I have joined as..."] },
    { id: "g2", text: "Say what you worked on before", starterPhrases: ["Before this I...", "I used to..."] },
    { id: "g3", text: "Ask one question", starterPhrases: ["Who should I...", "Can I ask..."] },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the remix works with the network off (plan 7.4)", () => {
  it("returns a scene while fetch throws", () => {
    vi.stubGlobal("fetch", () => {
      throw new Error("network is off");
    });
    const result = remixScene({
      scene,
      difficulty: 2,
      twist: TWISTS.gentle[0],
      id: "gen_11111111-2222-3333-4444-555555555555",
    });
    expect(result.scene.id).toBe("gen_11111111-2222-3333-4444-555555555555");
    expect(result.difficulty).toBe(3);
    expect(result.scene.scenario.endsWith(TWISTS.gentle[0])).toBe(true);
  });
});

describe("remixScene", () => {
  it("adds one twist sentence to the end of the scenario and changes nothing else", () => {
    const result = remixScene({
      scene,
      difficulty: 1,
      twist: TWISTS.hard[1],
      id: "gen_11111111-2222-3333-4444-555555555555",
    });
    expect(result.scene.scenario).toBe(`${scene.scenario} ${TWISTS.hard[1]}`);
    expect(result.scene.title).toBe(scene.title);
    expect(result.scene.goals).toEqual(scene.goals);
    expect(result.scene.openingLine).toBe(scene.openingLine);
  });

  it("does not mutate the catalogue scene it was given", () => {
    const before = JSON.stringify(scene);
    remixScene({ scene, difficulty: 3, twist: TWISTS.gentle[2], id: "gen_11111111-2222-3333-4444-555555555555" });
    expect(JSON.stringify(scene)).toBe(before);
  });

  it("refuses an empty twist", () => {
    expect(() => remixScene({ scene, difficulty: 1, twist: "  ", id: "gen_x" })).toThrow(/twist/);
  });
});

describe("harder", () => {
  it("goes one step up and stops at five", () => {
    expect(harder(1)).toBe(2);
    expect(harder(4)).toBe(5);
    expect(harder(5)).toBe(MAX_DIFFICULTY);
  });

  it("refuses a difficulty outside 1 to 5", () => {
    expect(() => harder(0)).toThrow(/difficulty/);
    expect(() => harder(6)).toThrow(/difficulty/);
  });
});

describe("remixSource", () => {
  it("picks the catalogue scene finished longest ago", () => {
    const source = remixSource([
      { scene: { ...scene, id: "b" }, difficulty: 2, doneAt: "2026-12-29T10:00:00Z" },
      { scene: { ...scene, id: "a" }, difficulty: 1, doneAt: "2026-12-20T10:00:00Z" },
      { scene: { ...scene, id: "c" }, difficulty: 3, doneAt: "2026-12-30T10:00:00Z" },
    ]);
    expect(source?.scene.id).toBe("a");
  });

  it("breaks a tie the same way every time", () => {
    const source = remixSource([
      { scene: { ...scene, id: "z" }, difficulty: 1, doneAt: "2026-12-20T10:00:00Z" },
      { scene: { ...scene, id: "m" }, difficulty: 1, doneAt: "2026-12-20T10:00:00Z" },
    ]);
    expect(source?.scene.id).toBe("m");
  });

  it("returns nothing when there is nothing finished", () => {
    expect(remixSource([])).toBeUndefined();
  });
});
