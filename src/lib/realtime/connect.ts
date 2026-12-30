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

export interface LiveCall {
  sendText(text: string): Promise<void>;
  setMuted(muted: boolean): void;
  /** The coach's audio, for the "is the coach talking" check in the speech meter. */
  remoteStream(): MediaStream | null;
  /** Ends the session on Google's side too. Resolves when it has, or after 3 seconds. */
  end(): Promise<void>;
}

export type ClosedReason = "completed" | "reconnect" | "lost";

/**
 * The slice of the SDK connection the event pump needs. Narrow on purpose: a test
 * can hand in a fake, and nothing here depends on the SDK's transport internals.
 */
export interface EventSource {
  receive(): AsyncIterable<unknown>;
  detach(): void;
}

/**
 * Reads the server's events until the interaction ends.
 *
 * Phase 1 never called `receive()`, which is the only way this SDK hands events
 * over, so `eventsSeen` was always 0 and no call ever had a transcript. This loop
 * is that missing half.
 *
 * The reason matters to the caller: `completed` means the interaction is over on
 * Google's side (nothing more is coming), `reconnect` means the server asked for a
 * new connection, and `lost` is anything else - a closed data channel or a throw
 * inside the iterator.
 */
export async function pumpEvents(
  source: EventSource,
  onServerEvent: (event: Record<string, unknown>) => void,
  onClosed: (reason: ClosedReason) => void,
): Promise<ClosedReason> {
  let reason: ClosedReason = "lost";
  try {
    for await (const raw of source.receive()) {
      const event = (
        typeof raw === "object" && raw !== null ? raw : {}
      ) as Record<string, unknown>;
      onServerEvent(event);
      if (
        event.event_type === "interaction.completed" ||
        event.event_type === "interaction.cancelled" ||
        event.event_type === "interaction.canceled"
      ) {
        reason = "completed";
        break;
      }
      if (event.event_type === "interaction.requires_reconnection") {
        reason = "reconnect";
        source.detach();
        break;
      }
    }
  } catch {
    reason = "lost";
  }
  onClosed(reason);
  return reason;
}

/** The part of a media stream that teardown needs, narrowed so a test can stand in. */
export interface StoppableStream {
  getTracks(): { stop(): void }[];
}

/** The closing half of a connection, narrowed so a test can stand in for it. */
export interface ClosableSession {
  complete(): Promise<void>;
  detach(): void;
}

/**
 * Ends a call: complete the interaction on Google's side, let the reading loop
 * finish (or give up after `waitMs`), detach, and stop the microphone - always,
 * including when `complete()` throws because the session is already gone.
 */
export async function endSession(
  session: ClosableSession,
  mediaStream: StoppableStream,
  reading: Promise<unknown>,
  waitMs = 3000,
): Promise<void> {
  try {
    await session.complete();
  } catch {
    /* already gone */
  }
  await Promise.race([reading, new Promise((resolve) => setTimeout(resolve, waitMs))]);
  try {
    session.detach();
  } catch {
    /* already detached */
  }
  mediaStream.getTracks().forEach((track) => track.stop());
}

export interface ConnectOptions {
  interactionId: string;
  authToken: string;
  mediaStream: MediaStream;
  audioElement: HTMLAudioElement;
  onServerEvent: (event: Record<string, unknown>) => void;
  onClosed: (reason: ClosedReason) => void;
  timeoutMs?: number;
}

/**
 * Connects and returns the session. The caller owns teardown: call `end()`, which
 * completes the interaction on Google's side, stops the reading loop and stops the
 * microphone tracks.
 */
export async function connectToGemini(o: ConnectOptions): Promise<LiveCall> {
  const client = new GoogleGenAI({ apiKey: o.authToken, apiVersion: "v1beta" });
  const transport = new InteractionWebRTCTransport({
    mediaStream: o.mediaStream,
    audioElement: o.audioElement,
  });

  const connection = await client.interactions.connect(
    o.interactionId,
    { transport, api_version: "v1beta" },
    { timeout_ms: o.timeoutMs ?? 30_000 },
  );

  const reading = pumpEvents(connection, o.onServerEvent, o.onClosed);

  return {
    sendText: (text) => connection.send(text),
    setMuted: (muted) => {
      transport.setAudioEnabled(!muted);
    },
    remoteStream: () => (transport.remoteMediaStream as unknown as MediaStream | undefined) ?? null,
    end: () => endSession(connection, o.mediaStream, reading),
  };
}
