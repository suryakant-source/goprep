"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Delete everything, behind a confirmation and a sentence that says what goes.
 *
 * The confirmation names the loss rather than asking "are you sure": the reports
 * are the only record of the practice, and a person deleting them should read that
 * once before they do.
 */
export function DeleteHistory() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function remove() {
    const confirmed = window.confirm(
      "Delete every call and report in your history? This cannot be undone.",
    );
    if (!confirmed) return;

    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/calls", { method: "DELETE" });
      if (!response.ok) {
        setMessage("Your history could not be deleted. Try again.");
        return;
      }
      router.refresh();
    } catch {
      setMessage("Your history could not be deleted. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-8 border-t border-neutral-200 pt-4">
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="text-xs font-medium text-red-700 underline disabled:opacity-50"
      >
        {busy ? "Deleting..." : "Delete all my calls and reports"}
      </button>
      {message ? <p className="mt-2 text-xs text-red-700">{message}</p> : null}
    </div>
  );
}
