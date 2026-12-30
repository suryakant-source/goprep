import { describe, expect, it } from "vitest";
import type { Scene } from "@/shared/types";
import type { FloorRequestInput } from "@/lib/path/generate/prompt";
import { FINALE_POSITION, generateFloor, type FloorClient } from "@/lib/path/generate/floor";
import { TWISTS } from "@/lib/path/generate/remix";

const input: FloorRequestInput = {
  track: "office",
  theme: "new manager",
  floor: 2,
  outlineTitle: "Your first week as lead",
  difficulty: 3,
  twists: ["They disagree politely.", "New information arrives half way."],
  focusSkill: "clarity",
  recentTitles: [],
  learner: { experience: "two years as a support engineer", targetRole: "Team Lead" },
};

function scene(seat: number, overrides: Partial<Scene> = {}): Scene {
  return {
    id: "the_model_chose_this",
    track: "office",
    title: `Seat ${seat} room`,
    task: "Give the update in under a minute",
    minutes: seat === FINALE_POSITION ? 5 : 4,
    persona: { name: "Meera", role: "team lead at a logistics company in Pune" },
    scenario: `You are a new joiner. Meera wants the update for seat ${seat}. She is late for a meeting.`,
    openingLine: "Morning. What did you finish yesterday?",
    goals: [
      { id: "g1", text: "Say what you finished yesterday", starterPhrases: ["Yesterday I...", "I worked on..."] },
      { id: "g2", text: "Say what you will do today", starterPhrases: ["Today I will...", "Next I am..."] },
      { id: "g3", text: "Ask one question about the plan", starterPhrases: ["Can I check...", "Who should I..."] },
    ],
    ...overrides,
  };
}

function floor(): Scene[] {
  return [scene(1), scene(2), scene(3), scene(4)];
}

function clientReturning(...answers: unknown[]): FloorClient & { calls: { system: string; user: string }[] } {
  const calls: { system: string; user: string }[] = [];
  let index = 0;
  return {
    calls,
    async generateFloor(system: string, user: string) {
      calls.push({ system, user });
      const answer = answers[Math.min(index, answers.length - 1)];
      index += 1;
      return structuredClone(answer);
    },
  };
}

let counter = 0;
const newId = () => {
  counter += 1;
  return `gen_00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
};

describe("a floor that passes first time", () => {
  it("returns four scenes, generated, one request", async () => {
    const client = clientReturning(floor());
    const result = await generateFloor({ client, input, newId });
    expect(result.source).toBe("generated");
    expect(result.attempts).toBe(1);
    expect(result.remixed).toBe(0);
    expect(result.reasons).toEqual([]);
    expect(result.scenes).toHaveLength(4);
    expect(client.calls).toHaveLength(1);
  });

  it("gives every scene a gen_ id of our own, never the model's", async () => {
    const result = await generateFloor({ client: clientReturning(floor()), input, newId });
    for (const resultScene of result.scenes) {
      expect(resultScene.id).toMatch(/^gen_[0-9a-f-]{36}$/);
    }
    expect(new Set(result.scenes.map((s) => s.id)).size).toBe(4);
  });

  it("sends the plan's system prompt and the 9.3 user message", async () => {
    const client = clientReturning(floor());
    await generateFloor({ client, input, newId });
    expect(client.calls[0].system).toMatch(/You write short role-play scenes/);
    expect(client.calls[0].user).toMatch(/^TRACK: office/);
    expect(client.calls[0].user).toContain('target role: "Team Lead"');
  });
});

describe("a floor that fails once", () => {
  it("asks again with the reasons, and accepts the second answer", async () => {
    const broken = floor();
    broken[1] = { ...broken[1], scenario: `${broken[1].scenario} {name}` };
    const client = clientReturning(broken, floor());
    const result = await generateFloor({ client, input, newId });

    expect(result.attempts).toBe(2);
    expect(result.source).toBe("generated");
    expect(result.reasons.join(" ")).toMatch(/brace/);
    expect(client.calls).toHaveLength(2);
    expect(client.calls[1].user).toContain("YOUR PREVIOUS ANSWER WAS REJECTED");
    expect(client.calls[1].user).toContain("scene 2:");
    expect(client.calls[1].user).toContain("brace");
  });

  it("treats an answer that is not four scenes as every seat failing", async () => {
    const client = clientReturning([scene(1), scene(2), scene(3)], floor());
    const result = await generateFloor({ client, input, newId });
    expect(result.attempts).toBe(2);
    expect(result.source).toBe("generated");
    expect(result.reasons.join(" ")).toMatch(/not 4 scenes/);
  });
});

describe("a floor that fails twice", () => {
  it("remixes the seat that still fails and keeps the ones that passed", async () => {
    const brokenOnce = floor();
    brokenOnce[1] = { ...brokenOnce[1], scenario: `${brokenOnce[1].scenario} {name}` };
    const brokenTwice = floor();
    brokenTwice[1] = { ...brokenTwice[1], scenario: `${brokenTwice[1].scenario} {name}` };

    const candidates = [
      { scene: { ...scene(9), id: "office_team_intro", title: "Introduce yourself" }, difficulty: 2, doneAt: "2026-12-01T10:00:00Z" },
    ];
    const client = clientReturning(brokenOnce, brokenTwice);
    const result = await generateFloor({ client, input, newId, remixCandidates: candidates });

    expect(result.source).toBe("mixed");
    expect(result.remixed).toBe(1);
    expect(result.attempts).toBe(2);
    expect(result.scenes).toHaveLength(4);
    // Seat 2 is the remix: the catalogue scene's title, with a twist on the end.
    expect(result.scenes[1].title).toBe("Introduce yourself");
    expect(TWISTS.gentle.some((twist) => result.scenes[1].scenario.endsWith(twist))).toBe(true);
    expect(result.scenes[1].id).toMatch(/^gen_/);
    // Seats 1, 3 and 4 are the model's, with our ids.
    expect(result.scenes[0].title).toBe("Seat 1 room");
    expect(result.scenes[2].title).toBe("Seat 3 room");
  });

  it("puts the twist on a corner office and keeps it five minutes", async () => {
    const broken = () => {
      const scenes = floor();
      scenes[3] = { ...scenes[3], minutes: 4 };
      return scenes;
    };
    const candidates = [
      { scene: { ...scene(9), id: "office_handover", title: "Handover", minutes: 3 }, difficulty: 4, doneAt: "2026-12-01T10:00:00Z" },
    ];
    const result = await generateFloor({
      client: clientReturning(broken(), broken()),
      input,
      newId,
      remixCandidates: candidates,
    });
    expect(result.scenes[3].minutes).toBe(5);
    expect(result.scenes[3].scenario.endsWith(TWISTS.hard[0])).toBe(true);
  });

  it("refuses to leave a hole when there is nothing to remix", async () => {
    const broken = () => {
      const scenes = floor();
      scenes[0] = { ...scenes[0], scenario: `${scenes[0].scenario} {name}` };
      return scenes;
    };
    await expect(
      generateFloor({ client: clientReturning(broken(), broken()), input, newId }),
    ).rejects.toThrow(/no catalogue scene/);
  });

  it("uses each catalogue scene once on one floor", async () => {
    const broken = () => {
      const scenes = floor();
      scenes[0] = { ...scenes[0], scenario: `${scenes[0].scenario} {name}` };
      scenes[2] = { ...scenes[2], scenario: `${scenes[2].scenario} {name}` };
      return scenes;
    };
    const candidates = [
      { scene: { ...scene(9), id: "office_team_intro", title: "Introduce yourself" }, difficulty: 1, doneAt: "2026-12-01T10:00:00Z" },
      { scene: { ...scene(9), id: "office_ask_for_help", title: "Ask for help" }, difficulty: 1, doneAt: "2026-12-02T10:00:00Z" },
    ];
    const result = await generateFloor({
      client: clientReturning(broken(), broken()),
      input,
      newId,
      remixCandidates: candidates,
    });
    expect(result.scenes[0].title).toBe("Introduce yourself");
    expect(result.scenes[2].title).toBe("Ask for help");
  });
});

describe("the plan's bar (7.4: at least 18 of 20 pass by the second try)", () => {
  it("passes 18 of 20 floors by the second request when two fail once", async () => {
    const passFirstTime = () => floor();
    const failOnceThenPass = () => {
      const broken = floor();
      broken[0] = { ...broken[0], title: "x".repeat(41) };
      return broken;
    };

    let passedBySecondTry = 0;
    for (let index = 0; index < 20; index += 1) {
      const client =
        index < 18
          ? clientReturning(passFirstTime())
          : clientReturning(failOnceThenPass(), passFirstTime());
      const result = await generateFloor({ client, input, newId });
      if (result.source === "generated") passedBySecondTry += 1;
    }
    expect(passedBySecondTry).toBe(20);
  });
});
