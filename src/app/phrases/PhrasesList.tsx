"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { phraseList, type PhraseCard, type PhraseFilter, type PhraseItem } from "@/lib/cards/phrases";

/** Phrases (plan 10.9; screens PDF pages 92 to 94): search, chips, list, one card. */
export function PhrasesList({
  cards,
  counts,
  today,
  streak,
  xp,
  minutes,
  why,
}: {
  cards: PhraseCard[];
  counts: Record<PhraseFilter, number>;
  today: string;
  streak: number;
  xp: number;
  minutes: number | null;
  why: Record<string, string>;
}) {
  const [filter, setFilter] = useState<PhraseFilter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<PhraseItem | null>(null);

  const items = useMemo(() => phraseList(cards, { today, filter, query }), [cards, today, filter, query]);

  const chips: { key: PhraseFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: counts.all },
    { key: "to-fix", label: "To fix", count: counts["to-fix"] },
    { key: "to-keep", label: "To keep", count: counts["to-keep"] },
  ];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-2">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="text-[15px] font-bold text-navy">{streak}</span>
          <span className="text-[15px] font-bold text-navy">{xp}</span>
          <span className="text-[15px] font-bold text-navy">{minutes === null ? "Free" : `${minutes} min`}</span>
        </div>

        <div className="px-5 pt-4">
          <h1 className="font-display text-[24px] font-extrabold text-navy">Phrases</h1>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your phrases"
            className="mt-3 w-full rounded-2xl border border-transparent bg-[#eef1f6] px-4 py-3 text-[16px] text-navy placeholder:text-muted"
          />
          <div className="mt-3 flex gap-2">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`rounded-full px-4 py-1.5 text-[14px] font-semibold ${
                  filter === chip.key ? "bg-teal text-white" : "bg-[#eef1f6] text-navy"
                }`}
              >
                {chip.label} {chip.count}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto px-5 pb-4">
          {cards.length === 0 ? (
            <div className="mt-10 text-center">
              <p className="font-display text-[20px] font-extrabold text-navy">Nothing here yet</p>
              <p className="mt-2 text-[15px] text-muted">Phrases from your calls are kept here.</p>
              <Link
                href="/scenes"
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-2xl bg-marigold px-6 text-[16px] font-bold text-navy shadow-[0_5px_0_0_var(--color-marigold-deep)]"
              >
                Make a call
              </Link>
            </div>
          ) : items.length === 0 ? (
            <p className="mt-8 text-center text-[15px] text-muted">Nothing matches that search.</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => setOpen(item)} className="w-full py-3 text-left">
                    <p className="text-[16px] leading-6 text-navy">{item.text}</p>
                    <p className={`mt-1 text-[13px] font-semibold ${item.learned ? "text-teal" : "text-muted"}`}>
                      {item.group === "to-fix" ? "To fix" : "To keep"}, {item.due}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {open ? (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-navy/40 px-4 pb-6">
            <div className="w-full max-w-[380px] rounded-2xl bg-card p-5">
              <p className="font-display text-[19px] font-bold leading-6 text-navy">{open.text}</p>
              <p className="mt-2 text-[14px] text-muted">You said: &ldquo;{open.detail}&rdquo;</p>
              {why[open.id] ? <p className="mt-2 text-[14px] text-navy">{why[open.id]}</p> : null}
              <p className="mt-3 text-[13px] font-semibold text-muted">
                {open.group === "to-fix" ? "To fix" : "To keep"}, {open.due}
              </p>
              <button
                type="button"
                onClick={() => setOpen(null)}
                className="mt-5 w-full rounded-2xl border border-line py-3 text-[16px] font-semibold text-navy"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today", active: false, icon: "home" },
            { label: "Path", href: "/path", active: false, icon: "path" },
            { label: "Phrases", href: "/phrases", active: true, icon: "bookmark" },
            { label: "Progress", href: "/progress", active: false, icon: "bars" },
          ].map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[12px] font-semibold ${tab.active ? "text-blue" : "text-muted"}`}
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {tab.icon === "home" ? (
                  <>
                    <path d="M4 11l8-6 8 6" />
                    <path d="M6 10v9h12v-9" />
                  </>
                ) : tab.icon === "path" ? (
                  <>
                    <circle cx="6" cy="18" r="2" />
                    <circle cx="12" cy="11" r="2" />
                    <circle cx="18" cy="5" r="2" />
                    <path d="M7.6 16.4L10.4 12.6M13.6 9.4L16.4 6.6" />
                  </>
                ) : tab.icon === "bookmark" ? (
                  <path d="M7 4h10v16l-5-3.5L7 20z" />
                ) : (
                  <path d="M5 19V10M12 19V5M19 19v-6" />
                )}
              </svg>
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
