import { afterEach, describe, expect, it, vi } from "vitest";
import { finishCall, fillersReliable, type FinishDeps, type FinishInput } from "@/lib/calls/finishCall";
import type { CallReport } from "@/shared/schemas";
import type { TranscriptTurn } from "@/shared/types";

const transcript: TranscriptTurn[] = [
  { itemId: "tr_0", speaker: "ai", text: "Is the payment page on track?", order: 0 },
  { itemId: "tr_1", speaker: "user", text: "Actually it is late, the testing got delayed because of one bug", order: 1 },
  { itemId: "tr_2", speaker: "ai", text: "When will it be ready?", order: 2 },
  { itemId: "tr_3", speaker: "user", text: "I think Thursday, and I will send you a note tomorrow morning", order: 3 },
  { itemId: "tr_4", speaker: "user", text: "The client is asking me every day for a date", order: 4 },
  { itemId: "tr_5", speaker: "user", text: "I am working on this since Monday and the fix is nearly done", order: 5 },
];

const report: CallReport = {
  goals: [
    { goalId: "g1", met: true, evidence: "it is late" },
    { goalId: "g2", met: true, evidence: "Thursday" },
    { goalId: "g3", met: false, evidence: "" },
  ],
  fixes: [
    { said: "I am working on this since Monday", better: "I have been working on this since Monday", why: "Use have been with since." },
  ],
  phrases: [{ phrase: "The new date is Thursday", whenToUse: "Giving a date" }],
  scores: { fluency: 3, clarity: 4, grammar: 3, confidence: 3 },
  summary: "Clear and direct.",
};

const metrics = { wordsPerMinute: 104, fillersPer100Words: 5 } as never;

function input(overrides: Partial<FinishInput> = {}): FinishInput {
  return {
    callId: "call-1",
    userId: "user-1",
    sceneId: "office_explain_delay",
    transcript,
    userSpeakingMs: 90_000,
    eventsSeen: 42,
    seconds: 240,
    interactionId: "int-1",
    startedAt: "2026-12-30T15:00:00.000Z",
    ...overrides,
  };
}

function deps(overrides: Partial<FinishDeps> = {}) {
  const order: string[] = [];
  const base: FinishDeps = {
    closeCall: vi.fn(async () => {
      order.push("close");
    }),
    settleCall: vi.fn(async () => {
      order.push("settle");
    }),
    cancelProviderSession: vi.fn(async () => {
      order.push("cancel");
    }),
    writeReport: vi.fn(async () => {
      order.push("report");
      return { status: "ready" as const, stars: 2, report, metrics };
    }),
    applyCallResult: vi.fn(async () => {
      order.push("apply");
      return true;
    }),
    insertCards: vi.fn(async () => {
      order.push("cards");
      return 2;
    }),
  };
  return { deps: { ...base, ...overrides }, order, base };
}

afterEach(() => {
  delete process.env.FILLERS_RELIABLE;
});

describe("the order", () => {
  it("closes, settles, cancels, writes the report, applies the score, writes the cards", async () => {
    const { deps: d, order } = deps();
    await finishCall(input(), d);
    expect(order).toEqual(["close", "settle", "cancel", "report", "apply", "cards"]);
  });

  it("settles with the seconds it was given", async () => {
    const { deps: d } = deps();
    await finishCall(input({ seconds: 187 }), d);
    expect(d.settleCall).toHaveBeenCalledWith("call-1", 187);
  });

  it("does not stop when the provider cancel fails", async () => {
    const { deps: d, order } = deps({
      cancelProviderSession: async () => {
        throw new Error("already ended");
      },
    });
    const outcome = await finishCall(input(), d);
    expect(outcome.score).not.toBeNull();
    expect(order).toEqual(["close", "settle", "report", "apply", "cards"]);
  });
});

describe("the score", () => {
  it("scores the plan's worked example from the report's rubric", async () => {
    const { deps: d } = deps();
    const outcome = await finishCall(input(), d);
    expect(outcome.score).toMatchObject({ score: 65, stars: 2 });
  });

  it("does not score a call that was too short", async () => {
    const { deps: d } = deps();
    const outcome = await finishCall(input({ seconds: 40 }), d);
    expect(outcome).toMatchObject({ scorable: false, score: null, cardsWritten: 0 });
    expect(d.applyCallResult).not.toHaveBeenCalled();
  });

  it("does not score when the report failed", async () => {
    const { deps: d } = deps({
      writeReport: async () => ({ status: "failed" as const, stars: 0, error: "The report model answered 503." }),
    });
    const outcome = await finishCall(input(), d);
    expect(outcome).toMatchObject({ scorable: false, reportStatus: "failed", score: null });
    expect(d.applyCallResult).not.toHaveBeenCalled();
  });

  it("passes fillers as null when they are not reliable", async () => {
    process.env.FILLERS_RELIABLE = "false";
    const { deps: d } = deps();
    const outcome = await finishCall(input(), d);
    // Pace alone: 104 words a minute scores 90, and with task 67 and language 56 that
    // is 0.4*67 + 0.4*56 + 0.2*90 = 67.0, where scoring fillers too gave 65.
    expect(outcome.score?.parts.delivery).toBe(90);
    expect(outcome.score?.score).toBe(67);
  });

  it("knows when fillers are on", () => {
    expect(fillersReliable()).toBe(true);
    process.env.FILLERS_RELIABLE = "false";
    expect(fillersReliable()).toBe(false);
  });
});

describe("sending the same completion twice", () => {
  it("applies nothing and writes no cards the second time", async () => {
    const { deps: d } = deps({ applyCallResult: async () => false });
    const outcome = await finishCall(input(), d);
    expect(outcome.cardsWritten).toBe(0);
    expect(d.insertCards).not.toHaveBeenCalled();
  });
});
