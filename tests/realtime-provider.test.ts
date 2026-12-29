import { afterEach, describe, expect, it } from "vitest";
import { buildInstructions } from "@/lib/prompt/buildInstructions";
import {
  CONCURRENCY_LIMIT_MESSAGE,
  DEFAULT_MAX_CONCURRENT_CALLS,
  evaluateConcurrency,
  readConcurrencyLimit,
} from "@/lib/realtime/concurrency";
import {
  buildGeminiHeaders,
  buildGeminiInteractionRequest,
  GEMINI_DEFAULT_LANGUAGE,
  GEMINI_DEFAULT_VOICE,
  GEMINI_INTERACTIONS_URL,
  geminiWebRtcUrl,
  readAuthToken,
  readInteractionId,
} from "@/lib/realtime/gemini";
import {
  DEFAULT_REALTIME_MODEL,
  DEFAULT_REALTIME_PROVIDER,
  readRealtimeModel,
  readRealtimeProvider,
  realtimeApiKeyVariable,
} from "@/lib/realtime/provider";
import { getScene } from "@/lib/scenes";
import {
  AUDIO_CONSENT_CHECKBOX_LABEL,
  AUDIO_CONSENT_TEXT,
  hasAcceptedConsent,
} from "@/shared/consent";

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

describe("Gemini Live over WebRTC", () => {
  const scene = getScene("office_daily_standup");
  const request = buildGeminiInteractionRequest({ scene, tutorStyle: "kind", model: "gemini-live-1" });

  it("creates the interaction on the documented endpoint", () => {
    expect(GEMINI_INTERACTIONS_URL).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
  });

  it("points the browser at the interaction's WebRTC endpoint", () => {
    expect(geminiWebRtcUrl("abc123")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions/abc123:webrtc",
    );
  });

  it("does not store the interaction", () => {
    expect(request.store).toBe(false);
    expect(request.model).toBe("gemini-live-1");
  });

  it("sends the instructions in the interaction, so they stay on the server", () => {
    expect(request.system_instruction).toBe(buildInstructions(scene, "kind"));
  });

  it("asks for low thinking and a single voice", () => {
    expect(request.generation_config.thinking_level).toBe("low");
    expect(request.generation_config.speech_config).toEqual([
      { voice: GEMINI_DEFAULT_VOICE, language: GEMINI_DEFAULT_LANGUAGE },
    ]);
  });

  it("lets the voice and language be chosen", () => {
    const custom = buildGeminiInteractionRequest({
      scene,
      tutorStyle: "strict",
      model: "gemini-4-live",
      voice: "Puck",
      language: "en-IN",
    });
    expect(custom.generation_config.speech_config[0]).toEqual({ voice: "Puck", language: "en-IN" });
    expect(custom.system_instruction).toBe(buildInstructions(scene, "strict"));
  });

  it("uses the documented key header and nothing else", () => {
    expect(buildGeminiHeaders("key-123")).toEqual({
      "x-goog-api-key": "key-123",
      "Content-Type": "application/json",
    });
  });

  it("reads the interaction id and the auth token, and refuses anything else", () => {
    expect(readInteractionId({ id: "int_1" })).toBe("int_1");
    expect(readInteractionId({ name: "nope" })).toBeNull();
    expect(readAuthToken({ auth_token: "tok_1" })).toBe("tok_1");
    expect(readAuthToken({ name: "nope" })).toBeNull();
    expect(readAuthToken(null)).toBeNull();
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

describe("audio consent", () => {
  it("says the free-tier truth in the text itself", () => {
    expect(AUDIO_CONSENT_TEXT).toContain("Google");
    expect(AUDIO_CONSENT_TEXT).toContain("improve their products");
    expect(AUDIO_CONSENT_TEXT).toContain("a person may listen");
    expect(AUDIO_CONSENT_TEXT).toContain("don't keep audio recordings");
  });

  it("gives the checkbox a label", () => {
    expect(AUDIO_CONSENT_CHECKBOX_LABEL.length).toBeGreaterThan(0);
  });

  it("treats no recorded acceptance as no consent", () => {
    expect(hasAcceptedConsent(null)).toBe(false);
    expect(hasAcceptedConsent(undefined)).toBe(false);
    expect(hasAcceptedConsent("")).toBe(false);
    expect(hasAcceptedConsent("2026-12-29T10:00:00.000Z")).toBe(true);
  });
});
