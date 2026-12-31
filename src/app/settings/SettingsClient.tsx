"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DELETE_ACCOUNT_COPY, DELETE_ACCOUNT_TITLE, DELETE_ACCOUNT_WORD, DELETE_CALLS_COPY, DELETE_CALLS_TITLE, canDeleteAccount } from "@/lib/settings/view";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Sheet = "none" | "reminder" | "delete-calls" | "delete-account";

const HOURS = [
  { hour: 9, label: "Morning, 9 AM" },
  { hour: 13, label: "Lunch, 1 PM" },
  { hour: 20, label: "Evening, 8 PM" },
  { hour: null, label: "Don't remind me" },
];

/** Settings (plan 10.12; screens PDF pages 100 to 103). */
export function SettingsClient({
  rows,
  reminderHour,
  reminderChannel,
  email,
}: {
  rows: { key: string; label: string; value: string }[];
  reminderHour: number | null;
  reminderChannel: "none" | "push" | "email";
  email: string;
}) {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet>("none");
  const [hour, setHour] = useState<number | null>(reminderHour);
  const [channel, setChannel] = useState<"push" | "email">(reminderChannel === "email" ? "email" : "push");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function saveReminder() {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/settings/reminder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hour, channel: hour === null ? "none" : channel }),
      });
      if (!response.ok) throw new Error("failed");
      setSheet("none");
      router.refresh();
    } catch {
      setNote("That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCalls() {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/settings/delete-calls", { method: "POST" });
      if (!response.ok) throw new Error("failed");
      setSheet("none");
      setNote("Your calls and reports are gone.");
      router.refresh();
    } catch {
      setNote("That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/settings/delete-account", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: typed }),
      });
      if (!response.ok) throw new Error("failed");
      await createSupabaseBrowserClient().auth.signOut();
      router.replace("/login");
    } catch {
      setNote("That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    router.replace("/login");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-4">
        <div className="px-5 pt-5">
          <h1 className="font-display text-[24px] font-extrabold text-navy">Settings</h1>

          <ul className="mt-3 divide-y divide-line">
            {rows.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  onClick={() => (row.key === "reminder" ? setSheet("reminder") : undefined)}
                  className="flex w-full items-center justify-between py-3 text-left"
                >
                  <span className="text-[16px] text-muted">{row.label}</span>
                  <span className="text-[16px] font-semibold text-navy">{row.value}</span>
                </button>
              </li>
            ))}
          </ul>

          {note ? <p className="mt-3 rounded-2xl bg-teal-soft px-4 py-3 text-[14px] text-navy">{note}</p> : null}

          <div className="mt-6 space-y-1">
            <a href="mailto:hello@careermonke.com" className="block py-2 text-[16px] font-semibold text-navy">
              Help
            </a>
            <button type="button" onClick={signOut} className="block w-full py-2 text-left text-[16px] font-semibold text-navy">
              Sign out
            </button>
            <button type="button" onClick={() => setSheet("delete-calls")} className="block w-full py-2 text-left text-[16px] font-semibold text-navy">
              {DELETE_CALLS_TITLE}
            </button>
            <button type="button" onClick={() => setSheet("delete-account")} className="block w-full py-2 text-left text-[16px] font-semibold text-bad">
              {DELETE_ACCOUNT_TITLE}
            </button>
          </div>

          <p className="mt-4 text-[13px] text-muted">Signed in as {email}</p>
        </div>

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today" },
            { label: "Path", href: "/path" },
            { label: "Phrases", href: "/phrases" },
            { label: "Progress", href: "/progress" },
          ].map((tab) => (
            <Link key={tab.label} href={tab.href} className="px-3 py-1 text-[12px] font-semibold text-muted">
              {tab.label}
            </Link>
          ))}
        </nav>

        {sheet === "reminder" ? (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-navy/40 px-4 pb-6">
            <div className="w-full max-w-[380px] rounded-2xl bg-card p-5">
              <p className="font-display text-[19px] font-bold text-navy">Reminder</p>
              <div className="mt-3 space-y-2">
                {HOURS.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setHour(option.hour)}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-[16px] ${
                      hour === option.hour ? "border-teal bg-teal-soft font-semibold text-navy" : "border-line text-navy"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {hour !== null ? (
                <>
                  <p className="mt-4 text-[13px] font-semibold uppercase tracking-wide text-muted">Send it by</p>
                  <div className="mt-2 flex gap-2">
                    {(["push", "email"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setChannel(option)}
                        className={`flex-1 rounded-2xl border px-4 py-2 text-[15px] font-semibold ${
                          channel === option ? "border-teal bg-teal-soft text-navy" : "border-line text-navy"
                        }`}
                      >
                        {option === "push" ? "Phone alert" : "Email"}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[13px] text-muted">One message a day at most. Never at night.</p>
                </>
              ) : null}
              <button
                type="button"
                onClick={saveReminder}
                disabled={busy}
                className="mt-5 min-h-14 w-full rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60"
              >
                {busy ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        ) : null}

        {sheet === "delete-calls" ? (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-navy/40 px-4 pb-6">
            <div className="w-full max-w-[380px] rounded-2xl bg-card p-5">
              <p className="font-display text-[19px] font-bold text-navy">Delete all calls and reports?</p>
              <p className="mt-2 text-[15px] leading-6 text-muted">{DELETE_CALLS_COPY}</p>
              <button
                type="button"
                onClick={deleteCalls}
                disabled={busy}
                className="mt-5 min-h-14 w-full rounded-2xl bg-bad text-[18px] font-bold text-white disabled:opacity-60"
              >
                {busy ? "Deleting..." : "Delete"}
              </button>
              <button type="button" onClick={() => setSheet("none")} className="mt-3 w-full py-3 text-[16px] font-semibold text-navy">
                Keep them
              </button>
            </div>
          </div>
        ) : null}

        {sheet === "delete-account" ? (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-navy/40 px-4 pb-6">
            <div className="w-full max-w-[380px] rounded-2xl bg-card p-5">
              <p className="font-display text-[19px] font-bold text-navy">{DELETE_ACCOUNT_TITLE}</p>
              <p className="mt-2 text-[15px] leading-6 text-muted">{DELETE_ACCOUNT_COPY}</p>
              <input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={`Type ${DELETE_ACCOUNT_WORD}`}
                className="mt-3 w-full rounded-2xl border border-line px-4 py-3 text-[16px] text-navy"
              />
              <button
                type="button"
                onClick={deleteAccount}
                disabled={busy || !canDeleteAccount(typed)}
                className="mt-4 min-h-14 w-full rounded-2xl bg-bad text-[18px] font-bold text-white disabled:opacity-50"
              >
                {busy ? "Deleting..." : DELETE_ACCOUNT_TITLE}
              </button>
              <button type="button" onClick={() => setSheet("none")} className="mt-3 w-full py-3 text-[16px] font-semibold text-navy">
                Keep my account
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
