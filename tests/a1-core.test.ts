import { afterEach, describe, expect, it } from "vitest";
import { buildInstructions } from "@/lib/prompt/buildInstructions";
import {
  DEFAULT_LIMITS,
  evaluateCostGuards,
  OVERALL_LIMIT_MESSAGE,
  PER_USER_LIMIT_MESSAGE,
  readCostLimits,
  startOfTodayIst,
} from "@/lib/realtime/costGuards";
import {
  buildClientSecretHeaders,
  buildClientSecretRequest,
  CLIENT_SECRET_TTL_SECONDS,
  CLIENT_SECRET_URL,
} from "@/lib/realtime/sessionConfig";
import { getScene } from "@/lib/scenes";

describe("cost guards", () => {
  const limits = { perUser: 20, allUsers: 200 };

  it("allows a call under both limits", () => {
    expect(evaluateCostGuards(limits, { userCallsToday: 19, allCallsToday: 199 })).toEqual({
      allowed: true,
    });
  });

  it("refuses with 429 at exactly the per-person limit", () => {
    expect(evaluateCostGuards(limits, { userCallsToday: 20, allCallsToday: 5 })).toEqual({
      allowed: false,
      status: 429,
      message: PER_USER_LIMIT_MESSAGE,
    });
  });

  it("refuses with 429 above the per-person limit", () => {
    const verdict = evaluateCostGuards(limits, { userCallsToday: 21, allCallsToday: 5 });
    expect(verdict.allowed).toBe(false);
    expect(verdict.allowed === false && verdict.status).toBe(429);
  });

  it("refuses with 503 at exactly the overall limit when the person is under theirs", () => {
    expect(evaluateCostGuards(limits, { userCallsToday: 3, allCallsToday: 200 })).toEqual({
      allowed: false,
      status: 503,
      message: OVERALL_LIMIT_MESSAGE,
    });
  });

  it("reports the per-person limit first when both are reached", () => {
    const verdict = evaluateCostGuards(limits, { userCallsToday: 25, allCallsToday: 300 });
    expect(verdict.allowed === false && verdict.status).toBe(429);
  });

  it("turns the per-person guard off at 0 and keeps the overall one", () => {
    expect(evaluateCostGuards({ perUser: 0, allUsers: 200 }, { userCallsToday: 999, allCallsToday: 5 }))
      .toEqual({ allowed: true });
    const verdict = evaluateCostGuards({ perUser: 0, allUsers: 200 }, { userCallsToday: 999, allCallsToday: 200 });
    expect(verdict.allowed === false && verdict.status).toBe(503);
  });

  it("turns the overall guard off at 0 and keeps the per-person one", () => {
    expect(evaluateCostGuards({ perUser: 20, allUsers: 0 }, { userCallsToday: 5, allCallsToday: 9999 }))
      .toEqual({ allowed: true });
    const verdict = evaluateCostGuards({ perUser: 20, allUsers: 0 }, { userCallsToday: 20, allCallsToday: 0 });
    expect(verdict.allowed === false && verdict.status).toBe(429);
  });

  it("allows everything when both guards are off", () => {
    expect(evaluateCostGuards({ perUser: 0, allUsers: 0 }, { userCallsToday: 1000, allCallsToday: 100000 }))
      .toEqual({ allowed: true });
  });
});

describe("the Asia/Kolkata day boundary", () => {
  it("starts the day at 18:30 UTC the previous evening", () => {
    const start = startOfTodayIst(new Date("2026-12-29T10:00:00Z")); // 15:30 IST on the 29th
    expect(start.toISOString()).toBe("2026-12-28T18:30:00.000Z");
  });

  it("counts a call at exactly 00:00:00 IST as the new day", () => {
    const start = startOfTodayIst(new Date("2026-12-29T18:30:00.000Z")); // 00:00:00 IST on the 30th
    expect(start.toISOString()).toBe("2026-12-29T18:30:00.000Z");
  });

  it("counts one millisecond earlier as the old day", () => {
    const start = startOfTodayIst(new Date("2026-12-29T18:29:59.999Z")); // 23:59:59.999 IST on the 29th
    expect(start.toISOString()).toBe("2026-12-28T18:30:00.000Z");
  });

  it("keeps the same day across a UTC date change", () => {
    const lateUtc = startOfTodayIst(new Date("2026-12-29T20:00:00Z")); // 01:30 IST on the 30th
    expect(lateUtc.toISOString()).toBe("2026-12-29T18:30:00.000Z");
  });
});

describe("readCostLimits", () => {
  const touched: string[] = [];
  function setEnv(name: string, value: string | undefined) {
    touched.push(name);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  afterEach(() => {
    for (const name of touched.splice(0)) delete process.env[name];
  });

  it("falls back to 20 and 200 when unset", () => {
    setEnv("MAX_CALLS_PER_USER_PER_DAY", undefined);
    setEnv("MAX_CALLS_PER_DAY_ALL_USERS", undefined);
    expect(readCostLimits()).toEqual(DEFAULT_LIMITS);
  });

  it("reads both values from the environment", () => {
    setEnv("MAX_CALLS_PER_USER_PER_DAY", "5");
    setEnv("MAX_CALLS_PER_DAY_ALL_USERS", "50");
    expect(readCostLimits()).toEqual({ perUser: 5, allUsers: 50 });
  });

  it("keeps 0 as a deliberate off switch", () => {
    setEnv("MAX_CALLS_PER_USER_PER_DAY", "0");
    setEnv("MAX_CALLS_PER_DAY_ALL_USERS", "0");
    expect(readCostLimits()).toEqual({ perUser: 0, allUsers: 0 });
  });

  it("falls back rather than guessing when the value is not a number", () => {
    setEnv("MAX_CALLS_PER_USER_PER_DAY", "twenty");
    setEnv("MAX_CALLS_PER_DAY_ALL_USERS", "-5");
    expect(readCostLimits()).toEqual(DEFAULT_LIMITS);
  });
});

describe("client secret request", () => {
  const scene = getScene("office_daily_standup");
  const body = buildClientSecretRequest({ scene, tutorStyle: "strict", model: "gpt-realtime-2.1-mini" });

  it("asks for a five-minute secret anchored at creation", () => {
    expect(body.expires_after).toEqual({ anchor: "created_at", seconds: CLIENT_SECRET_TTL_SECONDS });
    expect(CLIENT_SECRET_TTL_SECONDS).toBe(300);
  });

  it("uses the scene's instructions for the chosen style", () => {
    expect(body.session.instructions).toBe(buildInstructions(scene, "strict"));
  });

  it("passes the model through and asks for audio out", () => {
    expect(body.session.type).toBe("realtime");
    expect(body.session.model).toBe("gpt-realtime-2.1-mini");
    expect(body.session.output_modalities).toEqual(["audio"]);
  });

  it("sends languages, not language", () => {
    const transcription = body.session.audio.input.transcription;
    expect(transcription).toEqual({ model: "gpt-transcribe", languages: ["en"] });
    expect(transcription).not.toHaveProperty("language");
  });

  it("keeps near-field noise reduction, low-eagerness semantic VAD and the marin voice", () => {
    expect(body.session.audio.input.noise_reduction).toEqual({ type: "near_field" });
    expect(body.session.audio.input.turn_detection).toEqual({ type: "semantic_vad", eagerness: "low" });
    expect(body.session.audio.output).toEqual({ voice: "marin" });
  });

  it("carries no safety field anywhere in the request", () => {
    // Field names, not content: a scene may legitimately talk about workplace
    // safety, and a whole-body substring search would red on that one day and
    // look like a security check worth weakening.
    const fieldNames: string[] = [];
    const walk = (value: unknown) => {
      if (Array.isArray(value)) {
        value.forEach(walk);
        return;
      }
      if (value && typeof value === "object") {
        for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
          fieldNames.push(key);
          walk(inner);
        }
      }
    };
    walk(body);

    expect(fieldNames.some((name) => /safety/i.test(name))).toBe(false);
    expect(fieldNames).not.toContain("safety_identifier");
  });

  it("sends only the documented headers", () => {
    const headers = buildClientSecretHeaders("sk-test");
    expect(headers).toEqual({
      Authorization: "Bearer sk-test",
      "Content-Type": "application/json",
    });
    expect(Object.keys(headers).some((key) => /safety/i.test(key))).toBe(false);
  });

  it("posts to the documented endpoint", () => {
    expect(CLIENT_SECRET_URL).toBe("https://api.openai.com/v1/realtime/client_secrets");
  });
});
