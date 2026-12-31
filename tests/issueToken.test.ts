import { describe, expect, it, vi } from "vitest";
import {
  issueRealtimeToken,
  NOT_SIGNED_IN_MESSAGE,
  PROVIDER_FAILED_MESSAGE,
  UNKNOWN_SCENE_MESSAGE,
  type TokenDeps,
} from "@/lib/realtime/issueToken";
import { LIMIT_MESSAGES } from "@/lib/plan/limits";
import type { Scene } from "@/shared/types";

const scene: Scene = {
  id: "office_daily_standup",
  track: "office",
  title: "Daily Standup",
  task: "Say what you finished yesterday",
  minutes: 3,
  persona: { name: "Arjun", role: "team lead" },
  scenario: "The team is on a morning call.",
  openingLine: "What did you finish yesterday?",
  goals: [
    { id: "g1", text: "Say what you finished", starterPhrases: ["Yesterday I...", "I finished..."] },
    { id: "g2", text: "Say what is next", starterPhrases: ["Today I...", "Next I..."] },
    { id: "g3", text: "Name one blocker", starterPhrases: ["I am stuck on...", "One blocker is..."] },
  ],
};

const limits = { freeTotalSec: 720, daySec: 720, allDaySec: 36_000, maxActive: 5 };

function deps(overrides: Partial<TokenDeps> = {}): TokenDeps {
  return {
    getUser: async () => ({ id: "user-1" }),
    getScene: async () => scene,
    reserveCall: async () => ({ callId: "call-1", error: null }),
    createProviderSession: async () => ({ interactionId: "int-1", authToken: "tok-1" }),
    saveInteraction: async () => {},
    markCallFailed: async () => {},
    limits,
    model: "gemini-live-1",
    ...overrides,
  };
}

const request = { kind: "scene" as const, sceneId: "office_daily_standup", tutorStyle: "kind" as const };

describe("who may start a call", () => {
  it("refuses a request with no session", async () => {
    const result = await issueRealtimeToken(request, deps({ getUser: async () => null }));
    expect(result).toEqual({ ok: false, status: 401, message: NOT_SIGNED_IN_MESSAGE, code: "unauthorized" });
  });

  it("refuses a scene that does not exist", async () => {
    const result = await issueRealtimeToken(request, deps({ getScene: async () => null }));
    expect(result).toEqual({ ok: false, status: 404, message: UNKNOWN_SCENE_MESSAGE, code: "not_found" });
  });

  it("refuses a lesson call with no lesson id", async () => {
    const result = await issueRealtimeToken({ kind: "lesson", tutorStyle: "kind" }, deps());
    expect(result).toMatchObject({ ok: false, status: 400, code: "invalid" });
  });

  it("asks for the lesson's own scene when the call is a lesson", async () => {
    const getScene = vi.fn(async () => scene);
    await issueRealtimeToken({ kind: "lesson", lessonId: "6f1f5b9e-6a1c-4f3e-9d1a-2b3c4d5e6f70", tutorStyle: "kind" }, deps({ getScene }));
    expect(getScene).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "lesson", lessonId: "6f1f5b9e-6a1c-4f3e-9d1a-2b3c4d5e6f70", userId: "user-1" }),
    );
  });
});

describe("the limits", () => {
  it("turns each refusal code into its status and its words", async () => {
    for (const [code, status] of [
      ["plan_minutes", 402],
      ["free_used", 402],
      ["day_minutes", 402],
      ["lines_busy", 429],
      ["service_paused", 503],
      ["lesson_locked", 409],
    ] as const) {
      const result = await issueRealtimeToken(request, deps({ reserveCall: async () => ({ callId: null, error: code }) }));
      expect(result).toMatchObject({ ok: false, status, code });
      if (!result.ok) expect(result.message).toBe(LIMIT_MESSAGES[code]);
    }
  });

  it("passes the limits and the model to the reservation", async () => {
    const reserveCall = vi.fn(async () => ({ callId: "call-1", error: null }));
    await issueRealtimeToken(request, deps({ reserveCall }));
    expect(reserveCall).toHaveBeenCalledWith(expect.objectContaining({ limits, model: "gemini-live-1", userId: "user-1" }));
  });

  it("treats an unknown refusal as a bug, not as a message for a person", async () => {
    const result = await issueRealtimeToken(request, deps({ reserveCall: async () => ({ callId: null, error: "wat" }) }));
    expect(result).toMatchObject({ ok: false, status: 500 });
  });
});

describe("the provider", () => {
  it("marks the call failed when the provider does not answer", async () => {
    const markCallFailed = vi.fn(async () => {});
    const result = await issueRealtimeToken(
      request,
      deps({
        createProviderSession: async () => {
          throw new Error("503");
        },
        markCallFailed,
      }),
    );
    expect(result).toEqual({ ok: false, status: 502, message: PROVIDER_FAILED_MESSAGE });
    expect(markCallFailed).toHaveBeenCalledWith("call-1");
  });

  it("returns the session, the minutes and the hard stop", async () => {
    const result = await issueRealtimeToken(request, deps());
    expect(result).toEqual({
      ok: true,
      body: {
        callId: "call-1",
        clientSecret: "tok-1",
        interactionId: "int-1",
        model: "gemini-live-1",
        minutes: 3,
        hardStopSec: 210,
      },
    });
  });

  it("saves the provider's interaction id on the call", async () => {
    const saveInteraction = vi.fn(async () => {});
    await issueRealtimeToken(request, deps({ saveInteraction }));
    expect(saveInteraction).toHaveBeenCalledWith("call-1", "int-1");
  });
});
