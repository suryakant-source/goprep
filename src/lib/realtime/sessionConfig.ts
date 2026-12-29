import { buildInstructions } from "@/lib/prompt/buildInstructions";
import type { Scene, TutorStyle } from "@/shared/types";

/**
 * The OpenAI client-secret request body (plan 8.1 step 6), with the amendments
 * recorded in DEVIATIONS.md:
 *
 * - `transcription.languages: ["en"]`, not `language`: the reference says "For
 *   `gpt-transcribe` and `gpt-live-transcribe`, use `languages` instead. Do not
 *   send both fields."
 * - `expires_after.seconds: 300`, not 60: the browser only gets the secret after
 *   the microphone permission is granted.
 * - no `OpenAI-Safety-Identifier` header: no such header exists in the docs.
 */

export const CLIENT_SECRET_TTL_SECONDS = 300;

export interface ClientSecretRequestInput {
  scene: Scene;
  tutorStyle: TutorStyle;
  model: string;
}

export interface ClientSecretRequest {
  expires_after: { anchor: "created_at"; seconds: number };
  session: {
    type: "realtime";
    model: string;
    instructions: string;
    output_modalities: ["audio"];
    audio: {
      input: {
        noise_reduction: { type: "near_field" };
        transcription: { model: "gpt-transcribe"; languages: string[] };
        turn_detection: { type: "semantic_vad"; eagerness: "low" };
      };
      output: { voice: "marin" };
    };
  };
}

export function buildClientSecretRequest({
  scene,
  tutorStyle,
  model,
}: ClientSecretRequestInput): ClientSecretRequest {
  return {
    expires_after: { anchor: "created_at", seconds: CLIENT_SECRET_TTL_SECONDS },
    session: {
      type: "realtime",
      model,
      instructions: buildInstructions(scene, tutorStyle),
      output_modalities: ["audio"],
      audio: {
        input: {
          noise_reduction: { type: "near_field" },
          transcription: { model: "gpt-transcribe", languages: ["en"] },
          turn_detection: { type: "semantic_vad", eagerness: "low" },
        },
        output: { voice: "marin" },
      },
    },
  };
}

/** Only the two headers the docs use. Nothing guessed, nothing auth-adjacent. */
export function buildClientSecretHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
}

export const CLIENT_SECRET_URL = "https://api.openai.com/v1/realtime/client_secrets";
