import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RetryReport } from "@/app/reports/[callId]/RetryReport";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Notice } from "@/components/ui/Notice";
import { ScoreDial } from "@/components/ui/ScoreDial";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CallReport } from "@/shared/schemas";
import type { Metrics } from "@/lib/metrics";

// Reads the session on every request, so it cannot be prerendered.
export const dynamic = "force-dynamic";

/**
 * The report (plan 10.6). This is the product: everything before it is setup.
 *
 * The order is the design's and it is deliberate: the good thing first, then the
 * number, then the work. A grid of scores at the top would look like a dashboard
 * and teach less.
 *
 * Three states are real and all rendered as sentences: still being written, a
 * report that could not be written (with a retry), and a call too short to judge.
 * A Phase 1 report has no score out of 100, and keeps its own layout rather than
 * pretending to a number it never had.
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

  // The score exists only for a call finished after Phase 2 (call_scores arrives
  // with 0003). A missing table is not an error worth showing anyone.
  const { data: scoreRow } = await supabase
    .from("call_scores")
    .select("score, parts, skills, stars")
    .eq("call_id", callId)
    .maybeSingle();

  const stored = (reportRow?.report ?? null) as { report?: CallReport } | null;
  const report = stored?.report ?? null;
  const metrics = (reportRow?.metrics ?? null) as Metrics | null;
  const turns = Array.isArray(call.transcript) ? call.transcript.length : 0;
  const score = (scoreRow?.score ?? null) as number | null;
  const parts = (scoreRow?.parts ?? null) as { task: number; language: number; delivery: number | null } | null;
  const skills = (scoreRow?.skills ?? null) as Record<string, number> | null;

  return (
    <main className="mx-auto max-w-2xl px-5 pb-24 pt-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-navy">Your practice report</h1>
          <p className="mt-1 text-sm text-muted">
            {new Date(call.started_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            {call.duration_sec ? ` - ${Math.round(call.duration_sec / 60)} min` : ""}
            {` - ${turns} turns`}
          </p>
        </div>
        <Link href="/history" className="min-h-11 text-sm text-blue">
          All calls
        </Link>
      </div>

      {!reportRow ? (
        <div className="mt-6">
          {call.status === "started" ? (
            <Notice tone="info" title="This call has not finished yet">
              End the call and the report appears here.
            </Notice>
          ) : call.status === "failed" ? (
            <Notice tone="warn" title="This call ended before it finished">
              There is no report for it. A call that loses its connection keeps whatever was said, but
              there was not enough here to coach.
            </Notice>
          ) : (
            <Notice tone="info" title="We are still writing this one">
              It usually takes a few seconds. This page will show it when it is ready.
            </Notice>
          )}
        </div>
      ) : null}

      {reportRow && reportRow.status === "failed" ? (
        <div className="mt-6">
          <Notice
            tone="warn"
            title={
              reportRow.error === "Call too short for a report"
                ? "That was too short to score"
                : "We couldn't write this report"
            }
          >
            {reportRow.error === "Call too short for a report"
              ? "Speak for at least a minute. Your minutes were counted, but your day is still open."
              : "Your call is saved."}
            {reportRow.error !== "Call too short for a report" ? <RetryReport callId={callId} /> : null}
          </Notice>
        </div>
      ) : null}

      {report ? (
        <>
          {report.summary ? (
            <p className="mt-6 text-lg leading-relaxed text-navy">{report.summary.split(". ")[0]}.</p>
          ) : null}

          {score !== null ? (
            <div className="mt-6 flex items-center justify-center gap-6">
              <ScoreDial score={score} />
              <div>
                <p className="text-2xl font-semibold text-navy" aria-label={`${scoreRow?.stars ?? 0} of 3 stars`}>
                  {"★".repeat(Number(scoreRow?.stars ?? 0))}
                  <span className="text-line">{"★".repeat(3 - Number(scoreRow?.stars ?? 0))}</span>
                </p>
                <p className="mt-1 text-sm text-muted">
                  {Number(scoreRow?.stars ?? 0)} of 3 goals met
                </p>
              </div>
            </div>
          ) : null}

          {report.fixes.length > 0 ? (
            <section className="mt-8">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Three fixes</h2>
              <ul className="mt-3 space-y-3">
                {report.fixes.map((fix) => (
                  <Card as="li" key={fix.said}>
                    <p className="text-sm text-muted">{fix.said}</p>
                    <p className="mt-1 font-medium text-navy">{fix.better}</p>
                    <p className="mt-1 text-sm text-muted">{fix.why}</p>
                  </Card>
                ))}
              </ul>
            </section>
          ) : (
            <div className="mt-8">
              <Notice tone="info" title="Nothing big to fix">
                That is rare. Keep the phrases below.
              </Notice>
            </div>
          )}

          <section className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Your goals</h2>
            <ul className="mt-3 space-y-2">
              {report.goals.map((goal) => (
                <li key={goal.goalId} className="flex items-start gap-3">
                  <Chip tone={goal.met ? "done" : "neutral"}>{goal.met ? "Done" : "Not yet"}</Chip>
                  <span className="text-sm text-navy">{goal.evidence}</span>
                </li>
              ))}
            </ul>
          </section>

          {report.phrases.length > 0 ? (
            <section className="mt-8">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Phrases to keep</h2>
              <ul className="mt-3 space-y-2">
                {report.phrases.map((phrase) => (
                  <Card as="li" key={phrase.phrase}>
                    <p className="font-medium text-navy">{phrase.phrase}</p>
                    <p className="mt-1 text-sm text-muted">{phrase.whenToUse}</p>
                  </Card>
                ))}
              </ul>
            </section>
          ) : null}

          <details className="mt-8 rounded-card border border-line bg-card p-4">
            <summary className="cursor-pointer font-semibold text-navy">How you got this</summary>
            <div className="mt-3 space-y-3 text-sm text-navy">
              {parts ? (
                <ul className="space-y-1">
                  <li>Task: {parts.task} out of 100</li>
                  <li>Language: {parts.language} out of 100</li>
                  <li>Delivery: {parts.delivery === null ? "not enough speech to measure" : `${parts.delivery} out of 100`}</li>
                </ul>
              ) : null}
              {skills ? (
                <ul className="grid grid-cols-2 gap-2">
                  {Object.entries(skills).map(([name, value]) => (
                    <li key={name} className="rounded-lg bg-ground px-3 py-2">
                      <span className="block text-xs uppercase tracking-wide text-muted">{name}</span>
                      <span className="font-semibold">{value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      ["Fluency", report.scores.fluency],
                      ["Clarity", report.scores.clarity],
                      ["Grammar", report.scores.grammar],
                      ["Confidence", report.scores.confidence],
                    ] as const
                  ).map(([label, value]) => (
                    <li key={label} className="rounded-lg bg-ground px-2 py-2">
                      <span className="block text-[11px] uppercase tracking-wide text-muted">{label}</span>
                      <span className="font-semibold">{value}/5</span>
                    </li>
                  ))}
                </ul>
              )}
              {metrics ? (
                <p className="text-muted">
                  {metrics.userWords} words
                  {metrics.wordsPerMinute ? `, about ${metrics.wordsPerMinute} words a minute` : ""}
                  {metrics.fillerCount > 0 ? `, ${metrics.fillerCount} filler words` : ""}.
                </p>
              ) : null}
              {!score ? (
                <p className="text-muted">This call was made before scores out of 100.</p>
              ) : null}
            </div>
          </details>

          <details className="mt-3 rounded-card border border-line bg-card p-4">
            <summary className="cursor-pointer font-semibold text-navy">The whole call</summary>
            <ol className="mt-3 space-y-2 text-sm">
              {(Array.isArray(call.transcript) ? call.transcript : []).map(
                (turn: { itemId: string; speaker: string; text: string }) => (
                  <li key={turn.itemId} className={turn.speaker === "user" ? "text-navy" : "text-muted"}>
                    <span className="font-medium">{turn.speaker === "user" ? "You" : "Coach"}: </span>
                    {turn.text}
                  </li>
                ),
              )}
            </ol>
          </details>
        </>
      ) : null}

      <div className="mt-8">
        <Link href="/scenes">
          <Button variant="secondary">Practise another scene</Button>
        </Link>
      </div>
    </main>
  );
}
