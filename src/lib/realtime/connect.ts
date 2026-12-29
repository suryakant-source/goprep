import { GoogleGenAI, InteractionWebRTCTransport } from "@google/genai";

/**
 * The browser half of the Gemini Live call (plan 8.2, on the WebRTC track).
 *
 * The backend creates the interaction and mints an interaction-scoped token; this
 * module only opens the microphone and negotiates SDP against
 * `/v1beta/interactions/{id}:webrtc`. The API key never reaches this file.
 */

/**
 * Echo cancellation, noise suppression and auto gain are not preferences here: a
 * speaking coach that hears itself through the speakers is unusable, and it reads
 * as a broken app rather than an audio setting.
 */
export const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};

export class MicUnavailableError extends Error {
  constructor(cause: unknown) {
    super(
      "We could not start your microphone. Allow microphone access for this site, " +
        "and check that no other app is using it.",
    );
    this.name = "MicUnavailableError";
    this.cause = cause;
  }
}

export async function openMicrophone(
  constraints: MediaStreamConstraints = MIC_CONSTRAINTS,
): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (cause) {
    throw new MicUnavailableError(cause);
  }
}

export interface ConnectOptions {
  interactionId: string;
  authToken: string;
  mediaStream: MediaStream;
  audioElement: HTMLAudioElement;
  onServerEvent: (event: unknown) => void;
  timeoutMs?: number;
}

/**
 * Connects and returns the session. The caller owns teardown: stop the tracks,
 * close the session, remove the audio element.
 */
export async function connectToGemini({
  interactionId,
  authToken,
  mediaStream,
  audioElement,
  timeoutMs = 30_000,
}: ConnectOptions) {
  const client = new GoogleGenAI({ apiKey: authToken, apiVersion: "v1beta" });

  return client.interactions.connect(
    interactionId,
    {
      transport: new InteractionWebRTCTransport({ mediaStream, audioElement }),
      api_version: "v1beta",
    },
    { timeout_ms: timeoutMs },
  );
}

/** Stop everything this module started. Safe to call twice. */
export function teardownCall(session: { close?: () => void } | null, mediaStream: MediaStream | null) {
  try {
    session?.close?.();
  } catch {
    // A session that is already gone needs no closing.
  }
  mediaStream?.getTracks().forEach((track) => track.stop());
}
