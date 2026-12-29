import { afterEach, describe, expect, it } from "vitest";
import { buildInstructions } from "@/lib/prompt/buildInstructions";
import {
  CONCURRENCY_LIMIT_MESSAGE,
  DEFAULT_MAX_CONCURRENT_CALLS,
  evaluateConcurrency,
  readConcurrencyLimit,
} from "@/lib/realtime/concurrency";
import {
  buildGeminiTokenHeaders,
  buildGeminiTokenRequest,
  GEMINI_AUTH_TOKENS_URL,
  GEMINI_SESSION_TTL_MINUTES,
  GEMINI_START_WINDOW_MINUTES,
  readGeminiTokenName,
} from "@/lib/realtime/gemini";
import {
  DEFAULT_REALTIME_MODEL,
  DEFAULT_REALTIME_PROVIDER,
  readRealtimeModel,
  readRealtimeProvider,
  realtimeApiKeyVariable,
} from "@/lib/realtime/provider";
import { getScene } from "@/lib/scenes";

const touched: string[] = [];
function setEnv(name: string, value: string | undefined) {
  touched.push(name);
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
afterEach(() => {
  for (const name of touched.splice(0)) delete process.env[name];
});

describe("provider selection", () => {
  it("defaults to Gemini", () => {
    setEnv("REALTIME_PROVIDER", undefined);
    expect(DEFAULT_REALTIME_PROVIDER).toBe("gemini");
    expect(readRealtimeProvider()).toBe("gemini");
  });

  it("switches to OpenAI from the environment, and nothing else", () => {
    setEnv("REALTIME_PROVIDER", "openai");
    expect(readRealtimeProvider()).toBe("openai");
    setEnv("REALTIME_PROVIDER", "something-else");
    expect(readRealtimeProvider()).toBe("gemini");
  });

  it("defaults each provider to its own model and lets REALTIME_MODEL override", () => {
    setEnv("REALTIME_MODEL", undefined);
    expect(readRealtimeModel("gemini")).toBe(DEFAULT_REALTIME_MODEL.gemini);
    expect(readRealtimeModel("openai")).toBe(DEFAULT_REALTIME_MODEL.openai);
    setEnv("REALTIME_MODEL", "gemini-4-live");
    expect(readRealtimeModel("gemini")).toBe("gemini-4-live");
  });

  it("names the server-side key each provider needs", () => {
    expect(realtimeApiKeyVariable("gemini")).toBe("GOOGLE_AI_STUDIO_API_KEY");
    expect(realtimeApiKeyVariable("openai")).toBe("OPENAI_API_KEY");
  });
});

describe("Gemini ephemeral token request", () => {
  const scene = getScene("office_daily_standup");
  const now = new Date("2026-12-29T10:00:00.000Z");
  const request = buildGeminiTokenRequest({ scene, tutorStyle: "kind", model: "gemini-live-1", now });

  it("posts to the documented endpoint", () => {
    expect(GEMINI_AUTH_TOKENS_URL).toBe(
      "https://generativelanguage.googleapis.com/v1beta/auth_tokens",
    );
  });

  it("is single-use", () => {
    expect(request.uses).toBe(1);
  });

  it("opens a one-minute window to start and keeps the session for thirty", () => {
    expect(GEMINI_START_WINDOW_MINUTES).toBe(1);
    expect(GEMINI_SESSION_TTL_MINUTES).toBe(30);
    expect(request.newSessionExpireTime).toBe("2026-12-29T10:01:00.000Z");
    expect(request.expireTime).toBe("2026-12-29T10:30:00.000Z");
  });

  it("locks the token to the model and asks for audio", () => {
    expect(request.liveConnectConstraints.model).toBe("gemini-live-1");
    expect(request.liveConnectConstraints.config.responseModalities).toEqual(["AUDIO"]);
  });

  it("keeps the instructions on the server by locking them into the token", () => {
    expect(request.liveConnectConstraints.config.systemInstruction.parts[0].text).toBe(
      buildInstructions(scene, "kind"),
    );
  });

  it("uses the documented key header and nothing else", () => {
    expect(buildGeminiTokenHeaders("key-123")).toEqual({
      "x-goog-api-key": "key-123",
      "Content-Type": "application/json",
    });
  });

  it("reads the token from the name field and refuses anything else", () => {
    expect(readGeminiTokenName({ name: "auth_tokens/abc" })).toBe("auth_tokens/abc");
    expect(readGeminiTokenName({ token: "nope" })).toBeNull();
    expect(readGeminiTokenName(null)).toBeNull();
    expect(readGeminiTokenName("string")).toBeNull();
  });
});

describe("concurrency limit", () => {
  it("allows a call while there is room", () => {
    expect(evaluateConcurrency(5, 4)).toEqual({ allowed: true });
  });

  it("tells the sixth person to try again rather than failing silently", () => {
    expect(evaluateConcurrency(5, 5)).toEqual({
      allowed: false,
      status: 429,
      message: CONCURRENCY_LIMIT_MESSAGE,
    });
    expect(evaluateConcurrency(5, 9).allowed).toBe(false);
  });

  it("can be turned off", () => {
    expect(evaluateConcurrency(0, 100)).toEqual({ allowed: true });
  });

  it("defaults to five and reads the environment", () => {
    setEnv("MAX_CONCURRENT_CALLS", undefined);
    expect(DEFAULT_MAX_CONCURRENT_CALLS).toBe(5);
    expect(readConcurrencyLimit()).toBe(5);
    setEnv("MAX_CONCURRENT_CALLS", "3");
    expect(readConcurrencyLimit()).toBe(3);
    setEnv("MAX_CONCURRENT_CALLS", "nonsense");
    expect(readConcurrencyLimit()).toBe(5);
  });
});
