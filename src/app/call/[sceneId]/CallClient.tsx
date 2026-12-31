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
import {
  connectToGemini,
  MicUnavailableError,
  openMicrophone,
  type LiveCall,
} from "@/lib/realtime/connect";
import { LiveTranscript } from "@/lib/realtime/liveTranscript";
import { KICKOFF_TEXT, WRAP_UP_TEXT } from "@/lib/realtime/gemini";
import {
  attachSpeechMeter,
  createLevelProbe,
  type LevelProbe,
  type SpeechMeterHandle,
} from "@/lib/realtime/speechMeter";
import { readTokenResponse } from "@/lib/realtime/tokenResponse";
import {
  callStateView,
  endConfirm,
  hintPhrases,
  WRITING_STEPS,
  type CallAction,
  type CallFacts,
  type CallScreenState,
} from "@/lib/call/screenStates";
import { AUDIO_CONSENT_CHECKBOX_LABEL, AUDIO_CONSENT_TEXT } from "@/shared/consent";
import type { CompleteCallRequest, Scene, TokenResponse, TutorStyle } from "@/shared/types";

/**
 * The call screen, rebuilt to the Phase 2 design (plan 10.5, PDF pages 62 to 79).
 *
 * Dark on purpose: it is the one screen that should not feel like the rest of the app.
 * Everything that needs a microphone, a socket or a clock stays here; the words for
 * every state come from `src/lib/call/screenStates.ts` so the copy has one home.
 *
 * Three things this file is careful about, each learned the hard way elsewhere:
 * - The hard stop is exact and lives here, in the client. The model cannot see a
 *   clock, so the wrap-up is approximate and was written into the instructions;
 *   this timer is the only exact thing about the end of a call.
 * - A dropped socket keeps the transcript, and reconnecting reuses the interaction
 *   that was already paid for rather than reserving minutes twice.
 * - Nothing is claimed that did not happen: the transcript is only reported as
 *   saved when the save answered, and a failed save leaves the call in
 *   sessionStorage under `pending-call-<id>`.
 */

const CAPTION_TURNS = 4;
const NO_USER_TEXT_MS = 20_000;
const RECONNECT_WINDOW_MS = 60_000;

function mmss(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function pendingKey(callId: string): string {
  return `pending-call-${callId}`;
}

/** The app's own in-app browser cannot use a microphone, so say so before the call. */
function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|Line\/|LinkedInApp|Twitter|; wv\)/i.test(navigator.userAgent);
}

export function CallClient({
  scene,
  tutorStyle,
  consentAccepted,
  dayMinutes,
  planMinutes,
}: {
  scene: Scene;
  tutorStyle: TutorStyle;
  consentAccepted: boolean;
  dayMinutes: number;
  planMinutes: number;
}) {
  const router = useRouter();
  const [snapshot, dispatch] = useReducer(callReducer, INITIAL_CALL);
  const [captions, setCaptions] = useState<
    { id: string; who: string; text: string; interim: string }[]
  >([]);
  const [secondsLeft, setSecondsLeft] = useState(scene.minutes * 60);
  const [hintTaps, setHintTaps] = useState<number | null>(null);
  const [consent, setConsent] = useState(consentAccepted);
  const [muted, setMuted] = useState(false);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [failure, setFailure] = useState<CallScreenState | null>(null);
  const [writingStep, setWritingStep] = useState(0);
  const [canHear, setCanHear] = useState(true);
  const [copied, setCopied] = useState(false);
  const [inAppBrowser, setInAppBrowser] = useState(false);

  const sessionRef = useRef<LiveCall | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const tokenRef = useRef<TokenResponse | null>(null);
  const liveTranscriptRef = useRef<LiveTranscript | null>(null);
  const callIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const lostAtRef = useRef<number | null>(null);
  const lastUserTextAtRef = useRef<number | null>(null);
  const lastUserCaptionRef = useRef<string | null>(null);
  const wrapUpSentRef = useRef(false);
  const hardStopSentRef = useRef(false);
  const reconnectedRef = useRef(false);
  const eventsSeenRef = useRef(0);
  const meterRef = useRef<SpeechMeterHandle | null>(null);
  const remoteProbeRef = useRef<LevelProbe | null>(null);
  const localProbeRef = useRef<LevelProbe | null>(null);
  const ringRef = useRef<HTMLSpanElement | null>(null);
  const speakingMsRef = useRef(0);
  const kickoffTimerRef = useRef<number | null>(null);
  const wrapUpTextSentRef = useRef(false);

  const totalSeconds = scene.minutes * 60;
  const wrapUpAfter = wrapUpAtSeconds(scene.minutes);
  const hardStopAfter = hardStopAtSeconds(scene.minutes);

  useEffect(() => {
    // Deferred a tick: the browser's own user agent is only known on the client, and
    // setting state in an effect body would cascade a render before hydration ends.
    if (!isInAppBrowser()) return;
    const handle = window.setTimeout(() => setInAppBrowser(true), 0);
    return () => window.clearTimeout(handle);
  }, []);

  const refreshCaptions = useCallback(() => {
    const live = liveTranscriptRef.current;
    if (!live) return;
    const turns = live.captions(CAPTION_TURNS).map((line) => ({
      id: line.id,
      who: line.speaker === "user" ? "You" : scene.persona.name,
      text: line.text,
      interim: line.interim,
    }));
    const lastUser = [...turns].reverse().find((turn) => turn.who === "You");
    if (lastUser && lastUser.id !== lastUserCaptionRef.current) {
      lastUserCaptionRef.current = lastUser.id;
      lastUserTextAtRef.current = Date.now();
      setCanHear(true);
    }
    setCaptions(turns);
  }, [scene.persona.name]);

  const hangUp = useCallback(() => {
    speakingMsRef.current = meterRef.current?.meter.speakingMs ?? speakingMsRef.current;
    meterRef.current?.stop();
    meterRef.current = null;
    remoteProbeRef.current?.stop();
    remoteProbeRef.current = null;
    localProbeRef.current?.stop();
    localProbeRef.current = null;
    if (kickoffTimerRef.current !== null) {
      window.clearTimeout(kickoffTimerRef.current);
      kickoffTimerRef.current = null;
    }
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) {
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
        setFailure("saving_failed");
        return;
      }

      const body: CompleteCallRequest = {
        transcript: live.toTranscript(),
        durationSec: Math.round((Date.now() - startedAt) / 1000),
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

        if (!response.ok) {
          // The plan's promise: the call is still on this device, and Today offers
          // it again on the next visit.
          try {
            window.sessionStorage.setItem(pendingKey(callId), JSON.stringify(body));
          } catch {
            // A full or blocked sessionStorage does not change what we tell them.
          }
          setFailure("saving_failed");
          return;
        }
        dispatch({ type: "SAVED" });
        try {
          window.sessionStorage.removeItem(pendingKey(callId));
        } catch {
          // Nothing to clean up if storage is unavailable.
        }
        router.push(`/reports/${callId}`);
      } catch {
        try {
          window.sessionStorage.setItem(pendingKey(callId), JSON.stringify(body));
        } catch {
          // Same as above.
        }
        setFailure("saving_failed");
      }
    },
    [router],
  );

  /** Open the audio and negotiate the session with a token we already hold. */
  const connectWithToken = useCallback(
    async (stream: MediaStream, token: TokenResponse) => {
      const audio = new Audio();
      audio.autoplay = true;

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
          if (reason === "completed") {
            dispatch({ type: "END_TAPPED" });
            return;
          }
          lostAtRef.current = Date.now();
          dispatch({ type: "CONNECTION_LOST" });
        },
      });
      sessionRef.current = session;
      if (startedAtRef.current === null) startedAtRef.current = Date.now();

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

      kickoffTimerRef.current = window.setTimeout(() => {
        kickoffTimerRef.current = null;
        if (eventsSeenRef.current === 0) void sessionRef.current?.sendText(KICKOFF_TEXT);
      }, 1500);
      dispatch({ type: "CONNECTED" });
    },
    [refreshCaptions],
  );

  const start = useCallback(async () => {
    setFailure(null);

    if (!consent) {
      setFailure(null);
      return;
    }

    if (!consentAccepted) {
      try {
        const response = await fetch("/api/consent", { method: "POST" });
        if (!response.ok) {
          setFailure("saving_failed");
          return;
        }
      } catch {
        setFailure("saving_failed");
        return;
      }
    }

    dispatch({ type: "START" });
    liveTranscriptRef.current = new LiveTranscript();

    let stream: MediaStream;
    try {
      stream = await openMicrophone();
    } catch (error) {
      const name = (error as MicUnavailableError).cause;
      const kind =
        name instanceof DOMException ? name.name : "";
      setFailure(kind === "NotFoundError" || kind === "DevicesNotFoundError" ? "no_microphone" : "microphone_blocked");
      dispatch({ type: "MIC_DENIED" });
      return;
    }

    streamRef.current = stream;
    try {
      localProbeRef.current = createLevelProbe(stream);
    } catch {
      localProbeRef.current = null;
    }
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
        const code =
          payload && typeof payload === "object" && typeof (payload as { code?: unknown }).code === "string"
            ? (payload as { code: string }).code
            : "invalid";
        hangUp();
        dispatch({ type: "FAILED" });
        setFailure(refusalState(code));
        return;
      }
      token = readTokenResponse(payload);
    } catch {
      hangUp();
      dispatch({ type: "FAILED" });
      setFailure("lines_busy");
      return;
    }

    tokenRef.current = token;
    callIdRef.current = token.callId;

    try {
      await connectWithToken(stream, token);
    } catch {
      hangUp();
      dispatch({ type: "FAILED" });
      setFailure("lines_busy");
    }
  }, [connectWithToken, consent, consentAccepted, hangUp, scene.id, tutorStyle]);

  /**
   * Reconnect once, within a minute, on the interaction that was already opened:
   * a fresh token would reserve minutes twice for one practice.
   */
  const reconnect = useCallback(async () => {
    const token = tokenRef.current;
    const lostAt = lostAtRef.current;
    if (!token || reconnectedRef.current || lostAt === null || Date.now() - lostAt > RECONNECT_WINDOW_MS) {
      void saveCall("error");
      return;
    }
    reconnectedRef.current = true;
    dispatch({ type: "RESUME_TAPPED" });
    try {
      const stream = await openMicrophone();
      streamRef.current = stream;
      await connectWithToken(stream, token);
    } catch {
      hangUp();
      dispatch({ type: "CONNECTION_LOST" });
      setFailure(null);
    }
  }, [connectWithToken, hangUp, saveCall]);

  const endCall = useCallback(() => {
    setConfirmingEnd(false);
    hangUp();
    dispatch({ type: "END_TAPPED" });
  }, [hangUp]);

  const tapEnd = useCallback(() => {
    const startedAt = startedAtRef.current;
    const elapsed = startedAt === null ? 0 : Math.round((Date.now() - startedAt) / 1000);
    const ask = endConfirm(elapsed);
    if (!ask) {
      endCall();
      return;
    }
    setConfirmingEnd(true);
  }, [endCall]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    sessionRef.current?.setMuted(next);
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  }, [muted]);

  const facts: CallFacts = { dayMinutes, planMinutes, browser: "Chrome or Safari" };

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

  // "We can't hear you" after 20 seconds with nothing from the learner (10.5).
  const live = snapshot.state === "live" || snapshot.state === "wrapping_up";
  useEffect(() => {
    if (!live) return;
    const handle = window.setInterval(() => {
      const since = lastUserTextAtRef.current ?? startedAtRef.current;
      if (since !== null && Date.now() - since > NO_USER_TEXT_MS) setCanHear(false);
    }, 5000);
    return () => window.clearInterval(handle);
  }, [live]);

  // The ring moves with the learner's voice. Written straight to the node so a
  // 20 fps ring does not re-render the captions underneath it.
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    const probe = localProbeRef.current;
    const animate = () => {
      const node = ringRef.current;
      if (node) {
        const level = probe ? Math.min(1, probe.level() * 8) : 0.2;
        node.style.transform = `scale(${(1 + level * 0.18).toFixed(3)})`;
        node.style.opacity = `${(0.35 + level * 0.5).toFixed(3)}`;
      }
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [live]);

  // Saving starts when the reducer says so, and the endedBy the reducer recorded
  // is what the server is told - the page does not guess why the call ended.
  useEffect(() => {
    if (snapshot.state !== "saving") return;
    const handle = window.setTimeout(() => {
      void saveCall(snapshot.endedBy ?? "user");
    }, 0);
    return () => window.clearTimeout(handle);
  }, [snapshot.state, snapshot.endedBy, saveCall]);

  // The three lines that tick while the report is written (10.5, page 79).
  useEffect(() => {
    if (snapshot.state !== "saving") return;
    const first = window.setTimeout(() => setWritingStep(1), 700);
    const second = window.setTimeout(() => setWritingStep(2), 1600);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [snapshot.state]);

  useEffect(() => hangUp, [hangUp]);

  const hint = hintTaps === null ? null : hintPhrases(scene.goals, hintTaps);
  const showingFailure = inAppBrowser ? "in_app_browser" : failure;

  const runAction = (action: CallAction) => {
    switch (action.kind) {
      case "start":
      case "retry":
        if (failure === "saving_failed") {
          setFailure(null);
          void saveCall("error");
          return;
        }
        if (snapshot.state === "idle" && !failure) {
          void start();
          return;
        }
        window.location.reload();
        return;
      case "reconnect":
        void reconnect();
        return;
      case "finish":
        setFailure(null);
        void saveCall("error");
        return;
      case "keep-talking":
        setConfirmingEnd(false);
        return;
      case "end":
        endCall();
        return;
      case "warmup":
        router.push("/practise/warmup");
        return;
      case "copy-link":
        void navigator.clipboard
          ?.writeText(window.location.href)
          .then(() => setCopied(true))
          .catch(() => setCopied(false));
        return;
    }
  };

  const shell = "flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4";
  const card =
    "flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-navy text-white";

  // A state that stops the call: the words from screenStates, the actions under them.
  if (showingFailure) {
    const view = callStateView(showingFailure, facts);
    return (
      <main className={shell}>
        <div className={`${card} items-center justify-center px-7 text-center`}>
          <h1 className="font-display text-[24px] font-extrabold leading-8">{view.title}</h1>
          {view.lines.map((line) => (
            <p key={line} className="mt-3 text-[15px] leading-6 text-white/75">
              {line}
            </p>
          ))}
          <div className="mt-8 flex w-full flex-col gap-3">
            {view.actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => runAction(action)}
                className="rounded-2xl bg-marigold px-5 py-3.5 text-[16px] font-bold text-navy shadow-[0_4px_0_var(--color-marigold-deep)]"
              >
                {action.label}
              </button>
            ))}
            {showingFailure === "in_app_browser" && copied ? (
              <p className="text-[13px] text-white/70">Link copied.</p>
            ) : null}
            <Link href="/today" className="mt-2 text-[15px] font-semibold text-white/70 underline">
              Back to Today
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (snapshot.state === "connection_lost") {
    const view = callStateView("connection_lost", facts);
    return (
      <main className={shell}>
        <div className={`${card} items-center justify-center px-7 text-center`}>
          <h1 className="font-display text-[24px] font-extrabold leading-8">{view.title}</h1>
          {view.lines.map((line) => (
            <p key={line} className="mt-3 text-[15px] leading-6 text-white/75">
              {line}
            </p>
          ))}
          <div className="mt-8 flex w-full flex-col gap-3">
            <button
              type="button"
              onClick={() => runAction(view.actions[0])}
              className="rounded-2xl bg-marigold px-5 py-3.5 text-[16px] font-bold text-navy shadow-[0_4px_0_var(--color-marigold-deep)]"
            >
              {view.actions[0].label}
            </button>
            <button
              type="button"
              onClick={() => runAction(view.actions[1])}
              className="rounded-2xl border border-white/25 px-5 py-3.5 text-[16px] font-semibold text-white"
            >
              {view.actions[1].label}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (snapshot.state === "saving" || snapshot.state === "done") {
    return (
      <main className={shell}>
        <div className={`${card} items-center justify-center px-7`}>
          <h1 className="font-display text-[24px] font-extrabold">Writing your report</h1>
          <ul className="mt-8 w-full space-y-4">
            {WRITING_STEPS.map((step, index) => {
              const done = index < writingStep;
              const active = index === writingStep;
              return (
                <li key={step} className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className={`flex size-6 items-center justify-center rounded-full border ${
                      done ? "border-marigold bg-marigold text-navy" : "border-white/30 text-transparent"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                  <span className={`text-[16px] ${active ? "font-semibold text-white" : "text-white/60"}`}>
                    {index === 0 ? "Call saved" : index === 1 ? "Reading your call" : "Working out your score"}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-8 text-[14px] text-white/60">This opens by itself.</p>
        </div>
      </main>
    );
  }

  if (snapshot.state === "requesting_mic" || snapshot.state === "connecting") {
    return (
      <main className={shell}>
        <div className={`${card} px-7`}>
          <div className="pt-10 text-center">
            <p className="font-display text-[20px] font-bold">{scene.persona.name}</p>
            <p className="mt-0.5 text-[14px] text-white/60">{scene.persona.role}</p>
            <p className="mt-1 text-[15px] font-semibold tabular-nums text-white/80">
              {mmss(totalSeconds)}
            </p>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center">
            <span className="flex size-32 items-center justify-center rounded-full border border-white/20 text-[36px] font-semibold">
              {scene.persona.name.slice(0, 1)}
            </span>
            <p className="mt-8 text-[16px] font-semibold">
              {snapshot.state === "requesting_mic" ? "Ringing..." : "Connecting..."}
            </p>
            <p className="mt-2 text-[14px] text-white/60">Allow the microphone if your browser asks.</p>
          </div>
          <button
            type="button"
            onClick={endCall}
            className="mb-8 rounded-2xl border border-white/25 px-5 py-3.5 text-[16px] font-semibold text-white"
          >
            Cancel
          </button>
        </div>
      </main>
    );
  }

  if (!live) {
    // Before the call (page 62).
    return (
      <main className={shell}>
        <div className={`${card} px-6`}>
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <span className="flex size-24 items-center justify-center rounded-full border-2 border-marigold text-[30px] font-semibold">
              {scene.persona.name.slice(0, 1)}
            </span>
            <h1 className="mt-6 font-display text-[24px] font-extrabold leading-8">
              {scene.persona.name} is calling
            </h1>
            <p className="mt-2 text-[15px] leading-6 text-white/70">{scene.persona.role}</p>

            <ul className="mt-7 w-full space-y-3 text-left">
              {scene.goals.map((goal) => (
                <li key={goal.text} className="flex items-start gap-3">
                  <span aria-hidden className="mt-1 size-2 shrink-0 rounded-full bg-teal" />
                  <span className="text-[15px] leading-6 text-white/85">{goal.text}</span>
                </li>
              ))}
            </ul>

            {!consentAccepted ? (
              <div className="mt-6 w-full rounded-2xl border border-white/15 p-4 text-left">
                <p className="text-[13px] leading-5 text-white/70">{AUDIO_CONSENT_TEXT}</p>
                <label className="mt-3 flex items-start gap-2 text-[13px] leading-5 text-white/85">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    className="mt-0.5"
                  />
                  <span>{AUDIO_CONSENT_CHECKBOX_LABEL}</span>
                </label>
              </div>
            ) : null}

            <p className="mt-6 text-[14px] text-white/60">Find a quiet place. Headphones help.</p>
          </div>
          <button
            type="button"
            onClick={() => void start()}
            disabled={!consent}
            className="mb-8 rounded-2xl bg-marigold px-5 py-3.5 text-[16px] font-bold text-navy shadow-[0_4px_0_var(--color-marigold-deep)] disabled:opacity-50"
          >
            Start call
          </button>
          <p className="mb-6 text-center text-[12px] text-white/45">
            {tutorStyle === "strict" ? "Strict" : "Kind"} style. {scene.minutes} minutes, and the call
            stops itself at the end.
          </p>
        </div>
      </main>
    );
  }

  // Live (pages 64 to 69).
  const status = muted
    ? "You are muted"
    : snapshot.state === "wrapping_up"
      ? "Wrapping up"
      : secondsLeft <= 30
        ? "Wrapping up"
        : "Listening to you";

  return (
    <main className={shell}>
      <div className={`${card} relative px-5`}>
        <header className="flex items-start justify-between pt-8">
          <div>
            <p className="font-display text-[18px] font-bold leading-6">{scene.persona.name}</p>
            <p className="text-[13px] text-white/60">{scene.persona.role}</p>
          </div>
          <p className="text-[20px] font-bold tabular-nums text-white/85" aria-label="time left">
            {mmss(secondsLeft)}
          </p>
        </header>

        <div className="mt-6 flex flex-col items-center">
          <span className="relative flex size-28 items-center justify-center">
            <span
              ref={ringRef}
              aria-hidden
              className="absolute inset-0 rounded-full border-2 border-marigold"
              style={{ transform: "scale(1)", opacity: 0.4 }}
            />
            <span className="flex size-20 items-center justify-center rounded-full bg-white/10 text-[26px] font-semibold">
              {scene.persona.name.slice(0, 1)}
            </span>
          </span>
          <p className="mt-4 text-[15px] font-semibold text-white/85">{status}</p>
        </div>

        <div className="mt-5 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
          {captions.length === 0 ? (
            <p className="text-center text-[14px] text-white/45">
              Captions appear here as you and {scene.persona.name} speak.
            </p>
          ) : (
            captions.map((caption) => (
              <div
                key={caption.id}
                className={`rounded-2xl px-3.5 py-2.5 text-[15px] leading-6 ${
                  caption.who === "You" ? "ml-8 bg-teal/25 text-white/85" : "mr-8 bg-white/10 text-white/85"
                }`}
              >
                <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-white/50">
                  {caption.who}
                </p>
                <p>
                  {caption.text}
                  {caption.interim ? <span className="text-white/45"> {caption.interim}</span> : null}
                </p>
              </div>
            ))
          )}
        </div>

        {!canHear ? (
          <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-center text-[13px] text-white/80">
            {callStateView("cannot_hear", facts).lines[0]}
          </p>
        ) : null}

        {snapshot.state === "wrapping_up" ? (
          <p className="mt-3 text-center text-[13px] text-white/70">30 seconds left. Finish your thought.</p>
        ) : null}

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {scene.goals.map((goal) => (
            <span
              key={goal.text}
              className="max-w-[46%] truncate rounded-full border border-white/15 px-3 py-1.5 text-[12px] text-white/55"
            >
              {goal.text}
            </span>
          ))}
        </div>

        {hint ? (
          <aside className="mt-4 rounded-2xl bg-white/10 p-3.5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-white/50">Try starting with</p>
            <ul className="mt-1.5 space-y-1">
              {hint.map((phrase) => (
                <li key={phrase} className="text-[14px] leading-5 text-white/85">
                  &ldquo;{phrase}&rdquo;
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setHintTaps((taps) => ((taps ?? 0) + 1) % scene.goals.length)}
              className="mt-2 text-[12px] font-medium text-marigold underline"
            >
              Next hint
            </button>
          </aside>
        ) : null}

        <div className="mb-8 mt-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-2xl border border-white/20 px-3 py-3 text-[14px] font-semibold text-white"
          >
            {muted ? "Unmute" : "Mute"}
          </button>
          <button
            type="button"
            onClick={() => setHintTaps((taps) => (taps === null ? 0 : null))}
            className="rounded-2xl border border-white/20 px-3 py-3 text-[14px] font-semibold text-white"
          >
            Hint
          </button>
          <button
            type="button"
            onClick={tapEnd}
            className="rounded-2xl bg-marigold px-3 py-3 text-[14px] font-bold text-navy"
          >
            End
          </button>
        </div>

        {confirmingEnd ? (
          <div className="absolute inset-0 flex flex-col justify-end rounded-[37px] bg-black/50 px-4 pb-4">
            <div className="rounded-3xl bg-white p-5 text-center text-navy">
              <p className="font-display text-[18px] font-bold">End the call now?</p>
              <p className="mt-1 text-[14px] text-muted">Calls under a minute aren&rsquo;t scored.</p>
              <button
                type="button"
                onClick={() => setConfirmingEnd(false)}
                className="mt-4 w-full rounded-2xl bg-marigold px-5 py-3 text-[15px] font-bold text-navy shadow-[0_3px_0_var(--color-marigold-deep)]"
              >
                Keep talking
              </button>
              <button
                type="button"
                onClick={endCall}
                className="mt-2 w-full rounded-2xl border border-line px-5 py-3 text-[15px] font-semibold text-navy"
              >
                End call
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

/** The refusal code from the token route, as a screen state (plan 10.5). */
function refusalState(code: string): CallScreenState {
  switch (code) {
    case "lines_busy":
    case "rate_limited":
      return "lines_busy";
    case "day_minutes":
      return "day_minutes_used";
    case "plan_minutes":
    case "free_used":
      return "plan_minutes_used";
    case "service_paused":
      return "service_paused";
    default:
      return "lines_busy";
  }
}
