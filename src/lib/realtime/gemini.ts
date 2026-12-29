import { buildInstructions } from "@/lib/prompt/buildInstructions";
import type { Scene, TutorStyle } from "@/shared/types";

/**
 * Gemini Live ephemeral tokens.
 *
 * Checked against Google's Live API docs on 2026-12-29:
 * - POST https://generativelanguage.googleapis.com/v1beta/auth_tokens
 * - body: `uses`, `expireTime`, `newSessionExpireTime`, and `liveConnectConstraints`
 * - the response's `token.name` is the ephemeral token, used by the client as if
 *   it were an API key (query param `access_token`, or `Authorization: Token ...`)
 * - defaults are 1 minute to start a session and 30 minutes to keep it
 *
 * The token is locked to the session configuration, which is what keeps the
 * instructions on the server instead of in the browser.
 */

export const GEMINI_AUTH_TOKENS_URL =
  "https://generativelanguage.googleapis.com/v1beta/auth_tokens";

export const GEMINI_SESSION_TTL_MINUTES = 30;
export const GEMINI_START_WINDOW_MINUTES = 1;

export interface GeminiTokenRequest {
  uses: number;
  expireTime: string;
  newSessionExpireTime: string;
  liveConnectConstraints: {
    model: string;
    config: {
      responseModalities: ["AUDIO"];
      systemInstruction: { parts: { text: string }[] };
    };
  };
}

export interface GeminiTokenInput {
  scene: Scene;
  tutorStyle: TutorStyle;
  model: string;
  now: Date;
}

function minutesFrom(now: Date, minutes: number): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString();
}

export function buildGeminiTokenRequest({
  scene,
  tutorStyle,
  model,
  now,
}: GeminiTokenInput): GeminiTokenRequest {
  return {
    uses: 1,
    expireTime: minutesFrom(now, GEMINI_SESSION_TTL_MINUTES),
    newSessionExpireTime: minutesFrom(now, GEMINI_START_WINDOW_MINUTES),
    liveConnectConstraints: {
      model,
      config: {
        responseModalities: ["AUDIO"],
        systemInstruction: { parts: [{ text: buildInstructions(scene, tutorStyle) }] },
      },
    },
  };
}

export function buildGeminiTokenHeaders(apiKey: string): Record<string, string> {
  return {
    "x-goog-api-key": apiKey,
    "Content-Type": "application/json",
  };
}

/** The ephemeral token comes back as `name`. */
export function readGeminiTokenName(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const name = (payload as { name?: unknown }).name;
  return typeof name === "string" && name.length > 0 ? name : null;
}
