"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * The retry the failed-report screen offers (P0-3, fault F7).
 *
 * Phase 1 told people to reload the page, and nothing ever called
 * `POST /api/calls/[callId]/report`, so a failed report could never be retried.
 * This is that call. A ready answer refreshes the page, which renders the report;
 * a second failure says so instead of pretending to work.
 */
export function RetryReport({ callId }: { callId: string }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function retry() {
    setWorking(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/calls/${callId}/report`, { method: "POST" });
      const body = (await response.json().catch(() => null)) as
        | { status?: string; error?: string; message?: string }
        | null;

      if (!response.ok) {
        setMessage(body?.message ?? "The report could not be written. Try again in a minute.");
        setWorking(false);
        return;
      }
      if (body?.status === "ready") {
        router.refresh();
        return;
      }
      setMessage(body?.error ?? "The report could not be written. Try again in a minute.");
      setWorking(false);
    } catch {
      setMessage("Check your connection and try again.");
      setWorking(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => void retry()}
        disabled={working}
        className="rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {working ? "Writing the report..." : "Try again"}
      </button>
      {message ? (
        <p className="mt-2 text-xs text-amber-800" role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
    </div>
  );
}
