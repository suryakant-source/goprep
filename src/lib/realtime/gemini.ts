import { buildInstructions } from "@/lib/prompt/buildInstructions";
import type { Scene, TutorStyle } from "@/shared/types";

/**
 * Gemini Live over WebRTC, which is the transport the Live Interactions API
 * documents for browsers. Checked against Google's docs on 2026-12-29:
 *
 * 1. The backend creates the interaction: `POST /v1beta/interactions` with
 *    `model`, `store: false`, `system_instruction` and `generation_config`.
 * 2. The backend mints an interaction-scoped `auth_token` for that interaction.
 * 3. The browser sends an SDP offer to `POST /v1beta/interactions/{id}:webrtc`
 *    with that token, and audio then flows over RTP with JSON events on the
 *    "events" DataChannel.
 *
 * This is a different track from the older `BidiGenerateContent` WebSocket API,
 * whose `auth_tokens` + `liveConnectConstraints` shape is NOT what a browser
 * WebRTC session uses. The instructions travel in the interaction, so they never
 * leave the server.
 */

export const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

export function geminiWebRtcUrl(interactionId: string): string {
  return `${GEMINI_INTERACTIONS_URL}/${encodeURIComponent(interactionId)}:webrtc`;
}

/** The docs: mint with `POST /v1beta/interactions/{id}/auth_tokens`; the token is `auth_tokens/<hex>`. */
export function geminiAuthTokensUrl(interactionId: string): string {
  return `${GEMINI_INTERACTIONS_URL}/${encodeURIComponent(interactionId)}/auth_tokens`;
}

export interface GeminiInteractionRequest {
  model: string;
  store: false;
  system_instruction: string;
  generation_config: {
    thinking_level: "low";
    speech_config: { voice: string; language: string }[];
    /** Plan 9.1, Phase 2 only. */
    audio_config?: {
      vad_mode: "auto";
      end_of_speech_sensitivity: "low";
      silence_duration_ms: number;
    };
  };
}

export interface GeminiInteractionInput {
  scene: Scene;
  tutorStyle: TutorStyle;
  model: string;
  voice?: string;
  language?: string;
  /**
   * Plan 9.1, and only for the Phase 2 flag group: the person's difficulty and the
   * session settings that go with it. Absent means the Phase 1 request, unchanged,
   * so nobody outside the group hears a different coach.
   */
  phase2?: { difficulty: number };
}

/** The session settings from 9.1. Tuned at G0; if the API refuses a field, remove it and record that. */
export const PHASE2_AUDIO_CONFIG = {
  vad_mode: "auto",
  end_of_speech_sensitivity: "low",
  silence_duration_ms: 1200,
} as const;

/**
 * Two app messages sent as ordinary text input during a call (plan 9.1). They
 * exist because the model cannot see a clock: without the first, a silent start
 * can sit there; without the second, a call ends mid-sentence.
 */
export const KICKOFF_TEXT = "[App: The call has started. Say your opening line now.]";
export const WRAP_UP_TEXT =
  "[App: 30 seconds are left. Finish your point, thank them in one sentence, and stop asking questions.]";

export const GEMINI_DEFAULT_VOICE = "Fola";
export const GEMINI_DEFAULT_LANGUAGE = "en-US";

/**
 * No transcription fields are sent, and that is a correction rather than an
 * omission.
 *
 * The Live *WebSocket* API configures transcriptions with
 * `inputAudioTranscription` / `outputAudioTranscription`. The Interactions API is a
 * different surface and rejects those names outright: "Unknown parameter
 * 'input_audio_transcription'". Sending them turned every call into a 502 - the
 * interaction was never created.
 *
 * What the Interactions API does instead is recorded in DEVIATIONS section 19: the
 * interaction's own transcript is what we read, and the browser's `serverContent`
 * frames are what the assembler already parses. The next real call tells us whether
 * those frames carry transcriptions without being asked for.
 */
export function buildGeminiInteractionRequest({
  scene,
  tutorStyle,
  model,
  voice = GEMINI_DEFAULT_VOICE,
  language = GEMINI_DEFAULT_LANGUAGE,
  phase2,
}: GeminiInteractionInput): GeminiInteractionRequest {
  const instructions = phase2
    ? buildInstructions(scene, tutorStyle, { difficulty: phase2.difficulty })
    : buildInstructions(scene, tutorStyle);

  return {
    model,
    store: false,
    system_instruction: instructions,
    generation_config: {
      thinking_level: "low",
      speech_config: [{ voice, language }],
      ...(phase2 ? { audio_config: PHASE2_AUDIO_CONFIG } : {}),
    },
  };
}

export function buildGeminiHeaders(apiKey: string): Record<string, string> {
  return {
    "x-goog-api-key": apiKey,
    "Content-Type": "application/json",
  };
}

/** The interaction id the browser needs, from the create response. */
export function readInteractionId(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const id = (payload as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/** The interaction-scoped token, from the auth-token response. */
export function readAuthToken(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const token = (payload as { auth_token?: unknown }).auth_token;
  return typeof token === "string" && token.length > 0 ? token : null;
}
