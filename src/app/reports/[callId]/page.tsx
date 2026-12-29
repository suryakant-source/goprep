import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CallReport } from "@/shared/schemas";
import type { Metrics } from "@/lib/metrics";

// Reads the session on every request, so it cannot be prerendered: at build time
// there is no environment and no cookies, and a static shell here would be a page
// that always says "sign in".
export const dynamic = "force-dynamic";

/**
 * The report screen. This is the product: everything before it is setup.
 *
 * The order on the page is deliberate. The fixes, the goal that was not met and
 * the phrases are the coaching and they come first; the four scores are the summary
 * of them and sit underneath, small. A grid of numbers at the top would look more
 * like a dashboard and teach less.
 *
 * Three states are all real and all rendered as sentences: still being written, a
 * report that could not be written (with a retry), and a call too short to judge.
 */
export default async function ReportPage({ params }: { params: Promise<{ callId: string }> }) {
  const { callId } = await params;
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: call } = await supabase
    .from("calls")
    .select("id, scene_id, status, started_at, duration_sec, user_speaking_ms, transcript")
    .eq("id", callId)
    .maybeSingle();

  if (!call) notFound();

  const { data: reportRow } = await supabase
    .from("reports")
    .select("status, report, metrics, stars, error, report_model, created_at")
    .eq("call_id", callId)
    .maybeSingle();

  const stored = (reportRow?.report ?? null) as { report?: CallReport } | null;
  const report = stored?.report ?? null;
  const metrics = (reportRow?.metrics ?? null) as Metrics | null;
  const turns = Array.isArray(call.transcript) ? call.transcript.length : 0;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-neutral-900">Your practice report</h1>
        <Link href="/history" className="text-sm text-neutral-600 underline">
          All calls
        </Link>
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        {new Date(call.started_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
        {call.duration_sec ? ` - ${Math.round(call.duration_sec / 60)} min` : ""}
        {` - ${turns} turns`}
      </p>

      {!reportRow ? (
        <section className="mt-6 rounded-xl border border-neutral-200 p-4">
          {call.status === "started" ? (
            <>
              <p className="text-sm text-neutral-800">
                This call has not finished yet, so there is nothing to report on. End the call and the
                report appears here.
              </p>
            </>
          ) : call.status === "failed" ? (
            <p className="text-sm text-neutral-800">
              This call ended before it finished, so there is no report for it. A call that loses its
              connection keeps whatever was said, but there was not enough here to coach.
            </p>
          ) : (
            <>
              <p className="text-sm text-neutral-800">
                We are still writing this one. It usually takes a few seconds.
              </p>
              <p className="mt-2 text-xs text-neutral-500">Reload in a moment.</p>
            </>
          )}
        </section>
      ) : null}

      {reportRow && reportRow.status === "failed" ? (
        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">
            {reportRow.error === "Call too short for a report"
              ? "This call was too short to give useful feedback. Try a scene again and speak for a minute or two."
              : `The report could not be written (${reportRow.error ?? "unknown error"}).`}
          </p>
          {reportRow.error !== "Call too short for a report" ? (
            <p className="mt-2 text-xs text-amber-800">Reload the page to try again.</p>
          ) : null}
        </section>
      ) : null}

      {report ? (
        <>
          {report.summary ? (
            <section className="mt-6">
              <p className="text-base leading-relaxed text-neutral-900">{report.summary}</p>
            </section>
          ) : null}

          {report.fixes.length > 0 ? (
            <section className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Three things to change
              </h2>
              <ul className="mt-2 space-y-3">
                {report.fixes.map((fix) => (
                  <li key={fix.said} className="rounded-xl border border-neutral-200 p-3">
                    <p className="text-sm text-neutral-500 line-through">{fix.said}</p>
                    <p className="mt-1 text-sm font-medium text-neutral-900">{fix.better}</p>
                    <p className="mt-1 text-xs text-neutral-600">{fix.why}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              What the scene asked for
            </h2>
            <ul className="mt-2 space-y-2">
              {report.goals.map((goal) => (
                <li key={goal.goalId} className="rounded-xl border border-neutral-200 p-3">
                  <p className="text-sm font-medium text-neutral-900">
                    {goal.met ? "Done" : "Not yet"} - {goal.goalId.toUpperCase()}
                  </p>
                  <p className="mt-1 text-sm text-neutral-700">{goal.evidence}</p>
                </li>
              ))}
            </ul>
          </section>

          {report.phrases.length > 0 ? (
            <section className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Phrases to keep
              </h2>
              <ul className="mt-2 space-y-2">
                {report.phrases.map((phrase) => (
                  <li key={phrase.phrase} className="rounded-xl bg-neutral-50 p-3">
                    <p className="text-sm font-medium text-neutral-900">{phrase.phrase}</p>
                    <p className="mt-1 text-xs text-neutral-600">{phrase.whenToUse}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mt-8 border-t border-neutral-200 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Scores</h2>
            <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
              {(
                [
                  ["Fluency", report.scores.fluency],
                  ["Clarity", report.scores.clarity],
                  ["Grammar", report.scores.grammar],
                  ["Confidence", report.scores.confidence],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-lg bg-neutral-50 px-2 py-2">
                  <dt className="text-[11px] uppercase tracking-wide text-neutral-500">{label}</dt>
                  <dd className="text-lg font-semibold text-neutral-900">{value}</dd>
                </div>
              ))}
            </dl>
            {metrics ? (
              <p className="mt-3 text-xs text-neutral-500">
                {metrics.userWords} words
                {metrics.wordsPerMinute ? `, about ${metrics.wordsPerMinute} words a minute` : ""}
                {metrics.fillerCount > 0 ? `, ${metrics.fillerCount} filler words` : ""}.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      <div className="mt-8">
        <Link
          href="/scenes"
          className="inline-flex rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Practise another scene
        </Link>
      </div>
    </main>
  );
}
