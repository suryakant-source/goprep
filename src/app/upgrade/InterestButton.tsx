"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Term } from "@/lib/plan/offer";

/**
 * The offer screen's one button while checkout is closed.
 *
 * It says exactly what it does: records the wish, promises nothing, and charges
 * nothing. After it succeeds the button becomes a sentence, so a second click
 * cannot look like a second request.
 */
export function InterestButton({ term }: { term: Term }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setNote(null);
    try {
      const response = await fetch("/api/upgrade/interest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ term: term.id }),
      });
      if (!response.ok) throw new Error("failed");
      setDone(true);
    } catch {
      setNote("That didn't save. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="rounded-2xl bg-teal-soft px-4 py-3 text-center text-[15px] font-semibold text-teal">
        Noted. Checkout isn&apos;t open yet, so nothing has been charged.
      </p>
    );
  }

  return (
    <div>
      <Button variant="primary" busy={busy} onClick={ask} className="min-h-14 w-full rounded-2xl text-[17px]">
        Tell me when checkout opens
      </Button>
      {note ? (
        <p role="alert" className="mt-2 text-center text-[14px] text-bad">
          {note}
        </p>
      ) : (
        <p className="mt-2 text-center text-[13px] text-muted">No card, no charge, nothing to cancel.</p>
      )}
    </div>
  );
}
