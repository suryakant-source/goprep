import { describe, expect, it } from "vitest";
import {
  CallReportSchema,
  CompleteCallRequestSchema,
  SceneSchema,
} from "@/shared/schemas";

const validScene = {
  id: "office_daily_standup",
  track: "office",
  title: "Daily Standup",
  task: "Give your daily update to your team lead",
  minutes: 3,
  persona: { name: "Arjun", role: "team lead of a software team in Bengaluru" },
  scenario: "It is the 10 am daily standup on a video call.",
  openingLine: "Morning! Let's start with you. What did you finish yesterday?",
  goals: [
    { id: "g1", text: "Say what you finished yesterday", starterPhrases: ["a", "b"] },
    { id: "g2", text: "Say what you will work on today", starterPhrases: ["a", "b"] },
    { id: "g3", text: "Mention one blocker", starterPhrases: ["a", "b"] },
  ],
};

describe("SceneSchema", () => {
  it("accepts a scene with exactly 3 goals", () => {
    expect(SceneSchema.safeParse(validScene).success).toBe(true);
  });

  it("rejects a scene with 2 goals", () => {
    const twoGoals = { ...validScene, goals: validScene.goals.slice(0, 2) };
    expect(SceneSchema.safeParse(twoGoals).success).toBe(false);
  });

  it("rejects a track outside the three we have", () => {
    expect(SceneSchema.safeParse({ ...validScene, track: "sales" }).success).toBe(false);
  });
});

describe("CompleteCallRequestSchema", () => {
  const valid = {
    transcript: [{ itemId: "item_1", speaker: "user", text: "hello", order: 0 }],
    durationSec: 180,
    userSpeakingMs: 45_000,
    endedBy: "timer",
  };

  it("accepts a valid body", () => {
    expect(CompleteCallRequestSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an unknown endedBy", () => {
    expect(CompleteCallRequestSchema.safeParse({ ...valid, endedBy: "boom" }).success).toBe(false);
  });

  it("rejects a missing transcript", () => {
    const { transcript: _dropped, ...withoutTranscript } = valid;
    expect(CompleteCallRequestSchema.safeParse(withoutTranscript).success).toBe(false);
  });
});

describe("CallReportSchema", () => {
  const valid = {
    goals: [{ goalId: "g1", met: true, evidence: "I finished the login page." }],
    fixes: [{ said: "I have a doubt", better: "I have a question", why: "Clearer." }],
    phrases: [{ phrase: "I'm blocked on ...", whenToUse: "When you need help." }],
    scores: { fluency: 3, clarity: 4, grammar: 3, confidence: 3 },
    summary: "You spoke clearly. Work on pacing.",
  };

  it("accepts a valid report", () => {
    expect(CallReportSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a report with a missing score", () => {
    const bad = { ...valid, scores: { fluency: 3, clarity: 4, grammar: 3 } };
    expect(CallReportSchema.safeParse(bad).success).toBe(false);
  });

  it("carries no min or max limits, so the model's output is clamped in code instead", () => {
    const extreme = { ...valid, scores: { fluency: 99, clarity: 0, grammar: 7, confidence: -1 } };
    expect(CallReportSchema.safeParse(extreme).success).toBe(true);
  });
});
