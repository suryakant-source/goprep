"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildTiles, cardTypeFor, chooseOptions, type WarmupCard } from "@/lib/cards/build";
import {
  answer as answerCard,
  currentItem,
  progress,
  resultsPayload,
  score,
  startSession,
  type SessionState,
} from "@/lib/cards/session";

/**
 * One card set (plan 10.7; screens PDF pages 45 to 61).
 *
 * Three kinds of card, in the order the card's box earns: choose between two
 * versions, build the better sentence from its own words, or say it out loud and
 * judge yourself honestly. The rules live in `@/lib/cards/session`; this file draws
 * them and sends the first answers to the server once, at the end.
 */

/** A small seeded shuffle, so the tiles do not jump between renders. */
function shuffle<T>(items: T[], seed: number): T[] {
  let state = seed;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    const j = state % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function seedOf(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 2147483648;
  return hash;
}

const ACTION =
  "flex min-h-14 w-full items-center justify-center rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60";

export function CardSet({ set, cards, streak }: { set: string; cards: WarmupCard[]; streak: number }) {
  const router = useRouter();
  const [session, setSession] = useState<SessionState>(() => startSession(cards));
  const [pending, setPending] = useState<SessionState | null>(null);
  const [phase, setPhase] = useState<"ask" | "right" | "wrong" | "answer">("ask");
  const [picked, setPicked] = useState<number | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [sheet, setSheet] = useState(false);

  const item = currentItem(session);
  const card = item?.card;
  const type = card ? (card.kind === "phrase" ? "say" : cardTypeFor(card.box, card.answer) ?? "say") : "say";

  const options = useMemo(
    () => (card ? chooseOptions(card, () => 0.9) : []),
    [card?.prompt, card?.answer],
  );
  const tiles = useMemo(() => (card ? shuffle(buildTiles(card.answer), seedOf(card.answer)) : []), [card?.answer]);
  const answerWords = card ? buildTiles(card.answer) : [];

  async function save(final: SessionState) {
    setSaving(true);
    setSaveFailed(false);
    try {
      const response = await fetch(`/api/practise/${set}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: `${set}:${new Date().toISOString().slice(0, 10)}`, results: resultsPayload(final) }),
      });
      if (!response.ok) throw new Error("save failed");
      setSaved(true);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function record(correct: boolean) {
    if (!session.queue.length) return;
    // The card stays on screen with its feedback; the set moves on at Continue.
    const next = answerCard(session, correct);
    setPending(next);
    setPhase(correct ? "right" : "wrong");
    if (next.complete) void save(next);
  }

  function advance() {
    if (pending) setSession(pending);
    setPending(null);
    setPhase("ask");
    setPicked(null);
    setBuilt([]);
  }

  function retrySave() {
    void save(session);
  }

  if (!card) {
    const result = score(session);
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col justify-center bg-ground px-6 pb-8">
        <h1 className="text-center font-display text-[30px] font-extrabold text-navy">
          {set === "fixes" ? "Fixes done!" : "You're warmed up!"}
        </h1>

        {saveFailed ? (
          <div className="mt-8 rounded-2xl border border-line bg-card p-5 text-center">
            <p className="font-display text-[20px] font-bold text-navy">We couldn&apos;t save this set</p>
            <p className="mt-2 text-[15px] text-muted">Your answers are still here.</p>
            <button type="button" onClick={retrySave} disabled={saving} className={`${ACTION} mt-5`}>
              {saving ? "Saving..." : "Try again"}
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-3 gap-3">
            {[
              { label: "XP", value: saved ? "+10" : "+10" },
              { label: "Right first time", value: `${result.right} of ${result.right + result.wrong}` },
              { label: "Streak", value: String(streak) },
            ].map((cell) => (
              <div key={cell.label} className="rounded-2xl border border-line bg-card p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-muted">{cell.label}</p>
                <p className="mt-1 font-display text-[20px] font-extrabold text-navy">{cell.value}</p>
              </div>
            ))}
          </div>
        )}

        <Link href="/scenes" className={`${ACTION} mt-8`}>
          Go to your call
        </Link>
        <button type="button" onClick={() => router.push("/today")} className="mt-4 text-[15px] font-medium text-muted underline">
          Later
        </button>
      </main>
    );
  }

  const shown = phase === "right" || phase === "wrong" || phase === "answer";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col bg-ground px-5 pb-6 pt-8">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${Math.round(progress(session) * 100)}%` }} />
      </div>

      <h1 className="mt-7 font-display text-[24px] font-extrabold leading-8 text-navy">
        {type === "choose" ? "Which one is better?" : type === "build" ? "Build a better sentence" : "Say this better, out loud"}
      </h1>
      <p className="mt-1 text-[15px] text-muted">
        {type === "choose" ? "Pick the one you'd say at work." : type === "build" ? "" : "I can't hear you here, so be honest with yourself."}
      </p>

      {card.kind === "fix" && type !== "say" ? (
        <p className="mt-4 rounded-2xl bg-teal-soft px-4 py-3 text-[15px] text-navy">
          <span className="block text-[11px] uppercase tracking-wide text-teal">You said</span>
          {card.prompt}
        </p>
      ) : null}
      {card.kind === "phrase" ? (
        <p className="mt-4 rounded-2xl bg-teal-soft px-4 py-3 text-[15px] text-navy">
          <span className="block text-[11px] uppercase tracking-wide text-teal">When to use it</span>
          {card.prompt}
        </p>
      ) : null}

      {type === "choose" ? (
        <div className="mt-6 space-y-3">
          {options.map((option, index) => {
            const chosen = picked === index;
            const showRight = shown && option.correct;
            return (
              <button
                key={option.text}
                type="button"
                disabled={shown}
                onClick={() => setPicked(index)}
                className={`w-full rounded-2xl border-2 px-4 py-4 text-left text-[17px] leading-6 ${
                  showRight
                    ? "border-teal bg-teal-soft text-navy"
                    : chosen
                      ? "border-blue bg-blue-soft text-navy"
                      : "border-line bg-card text-navy"
                }`}
              >
                {option.text}
              </button>
            );
          })}
        </div>
      ) : null}

      {type === "build" ? (
        <>
          <div className="mt-6 flex min-h-[92px] flex-wrap content-start gap-2 rounded-2xl border-2 border-dashed border-line bg-card p-3">
            {built.length === 0 ? <span className="text-[15px] text-muted">Tap the words in order.</span> : null}
            {built.map((tileIndex, position) => (
              <button
                key={`${tileIndex}-${position}`}
                type="button"
                onClick={() => setBuilt(built.filter((_, index) => index !== position))}
                className="rounded-xl bg-blue px-3 py-2 text-[16px] text-white"
              >
                {tiles[tileIndex]}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {tiles.map((tile, index) =>
              built.includes(index) ? null : (
                <button
                  key={`${tile}-${index}`}
                  type="button"
                  onClick={() => setBuilt([...built, index])}
                  className="rounded-xl border border-line bg-card px-3 py-2 text-[16px] text-navy"
                >
                  {tile}
                </button>
              ),
            )}
          </div>
        </>
      ) : null}

      {type === "say" ? (
        <div className="mt-6 rounded-2xl bg-teal-soft px-4 py-4 text-[15px] text-navy">
          <span className="block text-[11px] uppercase tracking-wide text-teal">You said</span>
          {card.prompt}
        </div>
      ) : null}

      {shown ? (
        <div className={`mt-6 rounded-2xl px-4 py-4 ${phase === "right" ? "bg-teal-soft" : "bg-[#fff3e0]"}`}>
          <p className="font-display text-[18px] font-bold text-navy">
            {phase === "right" ? "Yes, that works!" : phase === "wrong" ? "Not yet. Try this:" : "Here is one way to say it:"}
          </p>
          <p className="mt-1 text-[16px] leading-6 text-navy">{card.answer}</p>
          {card.why ? <p className="mt-2 text-[14px] text-muted">{card.why}</p> : null}
        </div>
      ) : null}

      <div className="mt-auto pt-8">
        {phase === "ask" ? (
          type === "say" ? (
            <button type="button" onClick={() => setPhase("answer")} className={ACTION}>
              Show answer
            </button>
          ) : (
            <button
              type="button"
              disabled={type === "choose" ? picked === null : built.length === 0}
              onClick={() => {
                if (type === "choose") {
                  const correct = options[picked ?? 0]?.correct ?? false;
                  record(correct);
                } else {
                  const said = built.map((index) => tiles[index]).join(" ");
                  record(said === answerWords.join(" "));
                }
              }}
              className={ACTION}
            >
              Check
            </button>
          )
        ) : phase === "answer" ? (
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => record(false)} className="min-h-14 rounded-2xl border border-line bg-card text-[16px] font-semibold text-navy">
              Not yet
            </button>
            <button type="button" onClick={() => record(true)} className={ACTION}>
              Got it
            </button>
          </div>
        ) : (
          <button type="button" onClick={advance} className={ACTION}>
            {phase === "right" ? "Continue" : "Got it"}
          </button>
        )}

        <button type="button" onClick={() => setSheet(true)} className="mt-4 w-full text-[14px] font-medium text-muted underline">
          Leave this set
        </button>
      </div>

      {sheet ? (
        <div className="fixed inset-0 z-10 flex items-end justify-center bg-navy/40 px-4 pb-6">
          <div className="w-full max-w-[420px] rounded-2xl bg-card p-5 text-center">
            <p className="font-display text-[20px] font-bold text-navy">Leave now?</p>
            <p className="mt-1 text-[15px] text-muted">This set won&apos;t count yet.</p>
            <button type="button" onClick={() => setSheet(false)} className="mt-5 w-full rounded-2xl border border-line py-3 text-[16px] font-semibold text-navy">
              Stay
            </button>
            <Link href="/today" className="mt-3 block w-full rounded-2xl bg-marigold py-3 text-[16px] font-bold text-navy">
              Leave
            </Link>
          </div>
        </div>
      ) : null}
    </main>
  );
}
