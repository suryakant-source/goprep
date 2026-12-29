import { optionalEnv } from "@/lib/env";

/**
 * The realtime voice provider sits behind this module so switching providers is
 * a configuration change, not a rewrite. The call page, the token endpoint and
 * the transcript assembler talk to these types; only the provider modules know
 * the vendor's request shape.
 */

export type RealtimeProvider = "gemini" | "openai";

export const DEFAULT_REALTIME_PROVIDER: RealtimeProvider = "gemini";

/**
 * Per-provider default model. `gemini-live-1` is the default because its
 * published free tier (5 concurrent sessions, 20 sessions a day) is what makes
 * a closed pilot affordable; `gemini-4-live` is the stronger model on the same
 * endpoint and becomes the choice when the free tier is left behind.
 */
export const DEFAULT_REALTIME_MODEL: Record<RealtimeProvider, string> = {
  gemini: "gemini-live-1",
  openai: "gpt-realtime-2.1-mini",
};

export function readRealtimeProvider(): RealtimeProvider {
  const raw = optionalEnv("REALTIME_PROVIDER", DEFAULT_REALTIME_PROVIDER).toLowerCase();
  return raw === "openai" ? "openai" : "gemini";
}

/** The model for the provider in use; REALTIME_MODEL overrides it. */
export function readRealtimeModel(provider: RealtimeProvider): string {
  return optionalEnv("REALTIME_MODEL", DEFAULT_REALTIME_MODEL[provider]);
}

/** The server-side API key each provider needs. Never reaches the browser. */
export function realtimeApiKeyVariable(provider: RealtimeProvider): string {
  return provider === "gemini" ? "GOOGLE_AI_STUDIO_API_KEY" : "OPENAI_API_KEY";
}

export interface RealtimeTokenPlan {
  provider: RealtimeProvider;
  model: string;
  /** Short-lived credential handed to the browser. */
  clientSecret: string;
  minutes: number;
}
