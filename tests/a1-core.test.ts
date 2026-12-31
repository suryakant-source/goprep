import { afterEach, describe, expect, it } from "vitest";
import { buildInstructions } from "@/lib/prompt/buildInstructions";
import {
  buildClientSecretHeaders,
  buildClientSecretRequest,
  CLIENT_SECRET_TTL_SECONDS,
  CLIENT_SECRET_URL,
} from "@/lib/realtime/sessionConfig";
import { getScene } from "@/lib/scenes";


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
