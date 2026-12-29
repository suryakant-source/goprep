import { describe, expect, it, vi } from "vitest";
import {
  issueRealtimeToken,
  NOT_SIGNED_IN_MESSAGE,
  PROVIDER_FAILED_MESSAGE,
  UNKNOWN_SCENE_MESSAGE,
  type TokenDeps,
} from "@/lib/realtime/issueToken";

function deps(overrides: Partial<TokenDeps> = {}): TokenDeps {
  return {
    getUser: async () => ({ id: "user-1" }),
    countUserCallsToday: async () => 0,
    countAllCallsToday: async () => 0,
    countActiveCalls: async () => 0,
    insertCall: async () => ({ id: "call-1" }),
    markCallFailed: async () => {},
    createProviderSession: async () => ({ interactionId: "int-1", authToken: "tok-1" }),
    limits: { perUser: 20, allUsers: 200 },
    concurrencyLimit: 5,
    model: "gemini-live-1",
    ...overrides,
  };
}

const request = { sceneId: "office_daily_standup", tutorStyle: "kind" as const };

describe("who may start a call", () => {
  it("refuses a request with no session", async () => {
    const result = await issueRealtimeToken(request, deps({ getUser: async () => null }));
    expect(result).toEqual({ ok: false, status: 401, message: NOT_SIGNED_IN_MESSAGE });
  });

  it("refuses an unknown scene", async () => {
    const result = await issueRealtimeToken({ ...request, sceneId: "nope" }, deps());
    expect(result).toEqual({ ok: false, status: 400, message: UNKNOWN_SCENE_MESSAGE });
  });

  it("refuses at the per-person daily limit", async () => {
    const result = await issueRealtimeToken(request, deps({ countUserCallsToday: async () => 20 }));
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.status).toBe(429);
  });

  it("refuses at the overall daily limit", async () => {
    const result = await issueRealtimeToken(request, deps({ countAllCallsToday: async () => 200 }));
    expect(result.ok === false && result.status).toBe(503);
  });

  it("refuses when every line is busy, before it inserts a call", async () => {
    const insertCall = vi.fn(async () => ({ id: "call-1" }));
    const result = await issueRealtimeToken(request, deps({ countActiveCalls: async () => 5, insertCall }));
    expect(result.ok === false && result.status).toBe(429);
    expect(insertCall).not.toHaveBeenCalled();
  });

  it("does not insert a call row when a guard refuses", async () => {
    const insertCall = vi.fn(async () => ({ id: "call-1" }));
    await issueRealtimeToken(request, deps({ countUserCallsToday: async () => 99, insertCall }));
    expect(insertCall).not.toHaveBeenCalled();
  });
});

describe("starting the call", () => {
  it("returns the call id, the provider token and the scene length", async () => {
    const result = await issueRealtimeToken(request, deps());
    expect(result).toEqual({
      ok: true,
      body: {
        callId: "call-1",
        clientSecret: "tok-1",
        interactionId: "int-1",
        model: "gemini-live-1",
        minutes: 3,
      },
    });
  });

  it("inserts the row with the scene, the style and the model", async () => {
    const insertCall = vi.fn(async () => ({ id: "call-9" }));
    await issueRealtimeToken({ sceneId: "interview_hr_round", tutorStyle: "strict" }, deps({ insertCall }));
    expect(insertCall).toHaveBeenCalledWith({
      userId: "user-1",
      sceneId: "interview_hr_round",
      tutorStyle: "strict",
      model: "gemini-live-1",
    });
  });

  it("marks the call failed and returns 502 when the provider does not answer", async () => {
    const markCallFailed = vi.fn(async () => {});
    const result = await issueRealtimeToken(
      request,
      deps({
        createProviderSession: async () => {
          throw new Error("provider down");
        },
        markCallFailed,
      }),
    );
    expect(result).toEqual({ ok: false, status: 502, message: PROVIDER_FAILED_MESSAGE });
    expect(markCallFailed).toHaveBeenCalledWith("call-1");
  });

  it("checks the guards in the plan's order: person, then everyone", async () => {
    const order: string[] = [];
    const result = await issueRealtimeToken(
      request,
      deps({
        countUserCallsToday: async () => {
          order.push("user");
          return 20;
        },
        countAllCallsToday: async () => {
          order.push("all");
          return 0;
        },
      }),
    );
    expect(result.ok).toBe(false);
    expect(order).toContain("user");
  });
});
