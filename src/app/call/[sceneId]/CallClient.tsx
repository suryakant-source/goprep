"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  callReducer,
  hardStopAtSeconds,
  INITIAL_CALL,
  wrapUpAtSeconds,
} from "@/lib/realtime/callMachine";
import { connectToGemini, openMicrophone, type LiveCall } from "@/lib/realtime/connect";
import { LiveTranscript } from "@/lib/realtime/liveTranscript";
import { KICKOFF_TEXT, WRAP_UP_TEXT } from "@/lib/realtime/gemini";
import {
  attachSpeechMeter,
  createLevelProbe,
  type LevelProbe,
  type SpeechMeterHandle,
} from "@/lib/realtime/speechMeter";
import { readTokenResponse } from "@/lib/realtime/tokenResponse";
import { AUDIO_CONSENT_CHECKBOX_LABEL, AUDIO_CONSENT_TEXT } from "@/shared/consent";
import type { CompleteCallRequest, Scene, TokenResponse, TutorStyle } from "@/shared/types";

/**
 * The call screen (plan 8.3). Small on purpose: a face, a clock, the last few
 * captions, a hint, and a way out.
 *
 * Three things this file is careful about, each learned the hard way elsewhere:
 * - The hard stop is exact and lives here, in the client. The model cannot see a
 *   clock, so the wrap-up is approximate and was written into the instructions;
 *   this timer is the only exact thing about the end of a call.
 * - A dropped socket keeps the transcript. `connection_lost` exists in the reducer
 *   for a phone that loses signal mid-sentence, and the practice is not thrown
 *   away because the socket went.
 * - Nothing is claimed that did not happen. The transcript is only reported as
 *   saved when the save actually answered.
 */

const CAPTION_TURNS = 4;

function mmss(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function CallClient({
  scene,
  tutorStyle,
  consentAccepted,
}: {
  scene: Scene;
  tutorStyle: TutorStyle;
  consentAccepted: boolean;
}) {
  const router = useRouter();
  const [snapshot, dispatch] = useReducer(callReducer, INITIAL_CALL);
  const [captions, setCaptions] = useState<{ id: string; who: string; text: string }[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(scene.minutes * 60);
  const [notice, setNotice] = useState<string | null>(null);
  const [hintIndex, setHintIndex] = useState<number | null>(null);
  const [consent, setConsent] = useState(consentAccepted);

  const sessionRef = useRef<LiveCall | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveTranscriptRef = useRef<LiveTranscript | null>(null);
  const callIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const wrapUpSentRef = useRef(false);
  const hardStopSentRef = useRef(false);
  const eventsSeenRef = useRef(0);
  const meterRef = useRef<SpeechMeterHandle | null>(null);
  const remoteProbeRef = useRef<LevelProbe | null>(null);
  const speakingMsRef = useRef(0);
  const kickoffTimerRef = useRef<number | null>(null);
  const wrapUpTextSentRef = useRef(false);

  const totalSeconds = scene.minutes * 60;
  const wrapUpAfter = wrapUpAtSeconds(scene.minutes);
  const hardStopAfter = hardStopAtSeconds(scene.minutes);

  const refreshCaptions = useCallback(() => {
    const live = liveTranscriptRef.current;
    if (!live) return;
    const turns = live.captions(CAPTION_TURNS).map((line) => ({
      id: line.id,
      who: line.speaker === "user" ? "You" : scene.persona.name,
      text: line.text,
    }));
    setCaptions(turns);
  }, [scene.persona.name]);

  const hangUp = useCallback(() => {
    // Read the meter before it is stopped: the saved call reports what was measured.
    speakingMsRef.current = meterRef.current?.meter.speakingMs ?? speakingMsRef.current;
    meterRef.current?.stop();
    meterRef.current = null;
    remoteProbeRef.current?.stop();
    remoteProbeRef.current = null;
    if (kickoffTimerRef.current !== null) {
      window.clearTimeout(kickoffTimerRef.current);
      kickoffTimerRef.current = null;
    }
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) {
      // end() completes the interaction on Google's side, then stops the tracks.
      void session.end();
    } else {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    }
    streamRef.current = null;
  }, []);

  const saveCall = useCallback(
    async (endedBy: "user" | "timer" | "error") => {
      const callId = callIdRef.current;
      const live = liveTranscriptRef.current;
      const startedAt = startedAtRef.current;

      if (!callId || !live || startedAt === null) {
        setNotice("The call ended before it started. Nothing to save.");
        return;
      }

      const body: CompleteCallRequest = {
        transcript: live.toTranscript(),
        durationSec: Math.round((Date.now() - startedAt) / 1000),
        // Measured from the microphone every 50 ms, not from a provider event.
        userSpeakingMs: speakingMsRef.current,
        endedBy,
        eventsSeen: eventsSeenRef.current,
      };

      try {
        const response = await fetch(`/api/calls/${callId}/complete`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });

        if (response.status === 404) {
          setNotice(
            "Your practice is finished, but the report could not be saved. " +
              "The transcript from this call stays in this tab until you close it.",
          );
          return;
        }
        if (!response.ok) {
          setNotice("The call could not be saved. Nothing was lost - try again from the scenes page.");
          return;
        }
        dispatch({ type: "SAVED" });
        // Straight to the report: the feedback is the product, and a screen that
        // says "saved" and stops is a dead end.
        router.push(`/reports/${callId}`);
      } catch {
        setNotice("The call could not be saved. Check your connection and try again.");
      }
    },
    [],
  );

  const start = useCallback(async () => {
    setNotice(null);

    if (!consent) {
      setNotice("Tick the box about your voice before starting.");
      return;
    }

    // Record the acceptance before the call: the server refuses to mint a token
    // without it, so this is the write that unlocks the call rather than a formality.
    if (!consentAccepted) {
      try {
        const response = await fetch("/api/consent", { method: "POST" });
        if (!response.ok) {
          setNotice("Your agreement could not be saved, so the call cannot start yet. Try again.");
          return;
        }
      } catch {
        setNotice("Your agreement could not be saved, so the call cannot start yet. Check your connection.");
        return;
      }
    }
    dispatch({ type: "START" });
    liveTranscriptRef.current = new LiveTranscript();

    let stream: MediaStream;
    try {
      stream = await openMicrophone();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The microphone could not be opened.");
      dispatch({ type: "MIC_DENIED" });
      return;
    }

    streamRef.current = stream;
    dispatch({ type: "MIC_GRANTED" });

    let token: TokenResponse;
    try {
      const response = await fetch("/api/realtime/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sceneId: scene.id, tutorStyle }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string"
            ? (payload as { message: string }).message
            : "The call could not start.";
        setNotice(message);
        hangUp();
        dispatch({ type: "FAILED" });
        return;
      }
      token = readTokenResponse(payload);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The call could not start.");
      hangUp();
      dispatch({ type: "FAILED" });
      return;
    }

    callIdRef.current = token.callId;

    const audio = new Audio();
    audio.autoplay = true;

    try {
      const session = await connectToGemini({
        interactionId: token.interactionId,
        authToken: token.clientSecret,
        mediaStream: stream,
        audioElement: audio,
        onServerEvent: (event) => {
          eventsSeenRef.current += 1;
          liveTranscriptRef.current?.handle(event);
          refreshCaptions();
        },
        onClosed: (reason) => {
          // The reducer ignores both of these once the call is saving, so a normal
          // ending is not reported as a lost line.
          dispatch({ type: reason === "completed" ? "END_TAPPED" : "CONNECTION_LOST" });
        },
      });
      sessionRef.current = session;
      startedAtRef.current = Date.now();

      // Speaking time, and the coach's own level so a call on speakers does not
      // count the coach as the learner. A browser without Web Audio keeps working:
      // words per minute is simply empty.
      try {
        const remote = session.remoteStream();
        if (remote) remoteProbeRef.current = createLevelProbe(remote);
        meterRef.current = attachSpeechMeter(stream, () => {
          const probe = remoteProbeRef.current;
          return probe ? probe.level() > 0.01 : false;
        });
      } catch {
        meterRef.current = null;
      }

      // If nothing has arrived after 1.5 s the coach has not started; ask it to.
      kickoffTimerRef.current = window.setTimeout(() => {
        kickoffTimerRef.current = null;
        if (eventsSeenRef.current === 0) void sessionRef.current?.sendText(KICKOFF_TEXT);
      }, 1500);
      dispatch({ type: "CONNECTED" });
    } catch {
      setNotice("The voice service did not answer. Check your connection and try again.");
      hangUp();
      dispatch({ type: "FAILED" });
    }
  }, [consent, consentAccepted, hangUp, refreshCaptions, scene.id, tutorStyle]);

  const endCall = useCallback(() => {
    hangUp();
    dispatch({ type: "END_TAPPED" });
  }, [hangUp]);

  // The clock. One interval, started when the call goes live and cleared when it
  // leaves that state; the wrap-up prompt and the hard stop are both derived from
  // elapsed time rather than from two more timers that could drift apart.
  useEffect(() => {
    if (snapshot.state !== "live" && snapshot.state !== "wrapping_up") return;
    const startedAt = startedAtRef.current;
    if (startedAt === null) return;

    const tick = () => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSecondsLeft(totalSeconds - elapsed);

      if (!wrapUpSentRef.current && elapsed >= wrapUpAfter) {
        wrapUpSentRef.current = true;
        dispatch({ type: "WRAP_UP_DUE" });
        // The coach cannot see a clock; this is the only warning it gets.
        if (!wrapUpTextSentRef.current) {
          wrapUpTextSentRef.current = true;
          void sessionRef.current?.sendText(WRAP_UP_TEXT);
        }
      }
      if (!hardStopSentRef.current && elapsed >= hardStopAfter) {
        hardStopSentRef.current = true;
        hangUp();
        dispatch({ type: "HARD_STOP" });
      }
    };

    tick();
    const handle = window.setInterval(tick, 1000);
    return () => window.clearInterval(handle);
  }, [snapshot.state, totalSeconds, wrapUpAfter, hardStopAfter, hangUp]);

  // Saving starts when the reducer says so, and the endedBy the reducer recorded
  // is what the server is told - the page does not guess why the call ended.
  useEffect(() => {
    if (snapshot.state !== "saving") return;
    // Deferred by a tick on purpose: saveCall reports its outcome with setState,
    // and calling that synchronously inside an effect cascades renders.
    const handle = window.setTimeout(() => {
      void saveCall(snapshot.endedBy ?? "user");
    }, 0);
    return () => window.clearTimeout(handle);
  }, [snapshot.state, snapshot.endedBy, saveCall]);

  // A tab that closes mid-call still stops the microphone.
  useEffect(() => hangUp, [hangUp]);

  const live = snapshot.state === "live" || snapshot.state === "wrapping_up";
  const finished = snapshot.state === "saving" || snapshot.state === "done" || snapshot.state === "error";
  const hint =
    hintIndex === null ? null : { index: hintIndex, goal: scene.goals[hintIndex], next: hintIndex + 1 };
  const hintNext = hint && hint.next < scene.goals.length ? scene.goals[hint.next] : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-6 py-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            {scene.track} practice
          </p>
          <h1 className="mt-1 text-xl font-semibold text-neutral-900">{scene.title}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            {scene.persona.name}, {scene.persona.role}
          </p>
        </div>
        <div className="text-right">
          <p
            className={`text-2xl font-semibold tabular-nums ${
              snapshot.state === "wrapping_up" ? "text-amber-600" : "text-neutral-900"
            }`}
            aria-label="time left"
          >
            {mmss(live ? secondsLeft : totalSeconds)}
          </p>
          <p className="text-xs text-neutral-500">
            {snapshot.state === "wrapping_up" ? "wrapping up" : "left"}
          </p>
        </div>
      </header>

      <section className="mt-6 flex flex-col items-center">
        <div
          className={`flex h-28 w-28 items-center justify-center rounded-full text-3xl font-semibold text-white ${
            live ? "bg-emerald-600" : "bg-neutral-400"
          }`}
          aria-hidden
        >
          {scene.persona.name.slice(0, 1)}
        </div>
        <p className="mt-3 text-sm text-neutral-600">
          {snapshot.state === "idle" && "Ready when you are."}
          {snapshot.state === "requesting_mic" && "Waiting for your microphone."}
          {snapshot.state === "connecting" && "Connecting..."}
          {snapshot.state === "live" && "Listening. Talk normally."}
          {snapshot.state === "wrapping_up" && "Winding down - finish your thought."}
          {snapshot.state === "connection_lost" && "We lost the connection. Your transcript is kept."}
          {snapshot.state === "saving" && "Saving the call and writing your report - usually a few seconds."}
          {snapshot.state === "done" && "Saved."}
          {snapshot.state === "error" && "The call stopped."}
        </p>
      </section>

      <section className="mt-6 flex-1" aria-live="polite">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Last few turns</h2>
        {captions.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">
            Captions appear here as you and {scene.persona.name} speak.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {captions.map((caption) => (
              <li key={caption.id} className="rounded-lg bg-neutral-50 px-3 py-2">
                <p className="text-xs font-medium text-neutral-500">{caption.who}</p>
                <p className="text-sm text-neutral-800">{caption.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hint ? (
        <aside className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Hint {hint.index + 1} of {scene.goals.length}
          </p>
          <p className="mt-1 text-sm text-amber-900">{hint.goal.text}</p>
          <ul className="mt-2 space-y-1">
            {hint.goal.starterPhrases.map((phrase) => (
              <li key={phrase} className="text-sm text-amber-900">
                &ldquo;{phrase}&rdquo;
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setHintIndex(hintNext ? hint.index + 1 : null)}
            className="mt-2 text-xs font-medium text-amber-800 underline"
          >
            {hintNext ? "Next hint" : "Hide hints"}
          </button>
        </aside>
      ) : null}

      {notice ? (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{notice}</p>
      ) : null}

      {!consentAccepted && snapshot.state === "idle" ? (
        <section className="mt-6 rounded-xl border border-neutral-200 p-4">
          <h2 className="text-sm font-semibold text-neutral-900">Before you start</h2>
          <p className="mt-2 text-sm text-neutral-700">{AUDIO_CONSENT_TEXT}</p>
          <label className="mt-3 flex items-start gap-2 text-sm text-neutral-800">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-0.5"
            />
            <span>{AUDIO_CONSENT_CHECKBOX_LABEL}</span>
          </label>
        </section>
      ) : null}

      <footer className="mt-6 flex flex-wrap items-center gap-3">
        {snapshot.state === "idle" ? (
          <button
            type="button"
            onClick={() => void start()}
            disabled={!consent}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Start the call
          </button>
        ) : null}

        {live || snapshot.state === "connection_lost" ? (
          <>
            <button
              type="button"
              onClick={endCall}
              className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
            >
              End the call
            </button>
            <button
              type="button"
              onClick={() => setHintIndex(0)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800"
            >
              Hint
            </button>
          </>
        ) : null}

        {snapshot.state === "requesting_mic" || snapshot.state === "connecting" ? (
          <button
            type="button"
            onClick={endCall}
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800"
          >
            Cancel
          </button>
        ) : null}

        {finished ? (
          <Link
            href="/scenes"
            className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800"
          >
            Back to scenes
          </Link>
        ) : null}
      </footer>

      <p className="mt-6 text-xs text-neutral-500">
        {tutorStyle === "strict" ? "Strict" : "Kind"} style. {scene.minutes} minutes, and the call
        stops itself at the end.
      </p>
    </main>
  );
}
