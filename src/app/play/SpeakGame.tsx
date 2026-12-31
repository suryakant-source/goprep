"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Kullu } from "@/components/Kullu";
import { Button } from "@/components/ui/Button";
import { ROOM_SECONDS, clockFraction, clockLabel, pickTopic, roomLine, type RoomState, type Topic } from "@/lib/play/game";

/**
 * The room itself. One topic, one clock, no microphone.
 *
 * The clock is a real interval, not an animation: a person who switches tabs and
 * comes back sees the right number rather than a paused one. Nothing here talks to
 * the server, which is why it works with no account.
 */
export function SpeakGame() {
  const [topic, setTopic] = useState<Topic>(() => pickTopic(null, () => 0.42));
  const [state, setState] = useState<RoomState>("idle");
  const [left, setLeft] = useState(ROOM_SECONDS);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, []);

  function start() {
    if (tick.current) clearInterval(tick.current);
    setLeft(ROOM_SECONDS);
    setState("running");
    const startedAt = Date.now();
    tick.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = ROOM_SECONDS - elapsed;
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        if (tick.current) clearInterval(tick.current);
        setState("done");
      }
    }, 250);
  }

  function another() {
    if (tick.current) clearInterval(tick.current);
    setState("idle");
    setLeft(ROOM_SECONDS);
    setTopic((current) => pickTopic(current.id));
  }

  const fraction = clockFraction(left);

  return (
    <div className="rounded-[24px] border border-line bg-card p-5">
      <div className="flex items-center gap-3">
        <Kullu className="h-auto w-[56px] shrink-0" />
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-wide text-teal">The 60-second room</p>
          <p className="text-[13px] text-muted">No microphone. Nobody is marking you.</p>
        </div>
        <div className="ml-auto text-right">
          <p className="font-display text-[26px] font-extrabold leading-7 text-navy">{clockLabel(left)}</p>
        </div>
      </div>

      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-marigold transition-[width] duration-300" style={{ width: `${Math.round(fraction * 100)}%` }} />
      </div>

      <p className="mt-4 text-[17px] font-bold leading-7 text-navy">{topic.prompt}</p>
      {state !== "idle" ? <p className="mt-2 text-[14px] leading-6 text-muted">{topic.nudge}</p> : null}

      <p aria-live="polite" className="mt-3 text-[14px] font-semibold text-teal">
        {roomLine(state, left)}
      </p>

      <div className="mt-4 flex flex-col gap-2">
        {state === "running" ? (
          <Button variant="secondary" onClick={another} className="min-h-12 w-full rounded-2xl">
            Different topic
          </Button>
        ) : state === "done" ? (
          <>
            <Link
              href="/login?next=/start"
              className="flex min-h-14 items-center justify-center rounded-2xl bg-marigold px-4 text-center text-[17px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
            >
              Do it with Kullu, who answers back
            </Link>
            <Button variant="secondary" onClick={another} className="min-h-12 w-full rounded-2xl">
              Another topic
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" onClick={start} className="min-h-14 w-full rounded-2xl text-[17px]">
              Start the clock
            </Button>
            <Button variant="secondary" onClick={another} className="min-h-12 w-full rounded-2xl">
              Another topic
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
