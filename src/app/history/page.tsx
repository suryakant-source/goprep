import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getScene } from "@/lib/scenes";
import { DeleteHistory } from "./DeleteHistory";

// Reads the session on every request, so it cannot be prerendered: at build time
// there is no environment and no cookies, and a static shell here would be a page
// that always says "sign in".
export const dynamic = "force-dynamic";

/**
 * One row per call. Date, scene, how long, and the report's headline - the summary
 * the report already carries, not a second summary computed here.
 *
 * A call with no report yet says so rather than showing an empty row: "still being
 * written" and "failed" are different things to the person reading it.
 */

/**
 * What to say under a call that has no summary to show.
 *
 * The failure this replaces: every call without a report said "still being
 * written", including calls from twenty minutes earlier that had been swept as
 * abandoned. That reads as an app that is stuck, and it is not true. Four states,
 * four sentences, and none of them promise something that will not arrive.
 */
function historyLine(
  report: { status: string; report: unknown } | undefined,
  callStatus: string,
): string {
  if (report) {
    if (report.status === "ready") {
      const summary = (report.report as { report?: { summary?: string } } | null)?.report?.summary ?? "";
      return summary || "Report ready.";
    }
    return "No report for this call - it was too short or could not be written.";
  }
  if (callStatus === "started") return "This call has not finished.";
  if (callStatus === "failed") return "This call ended before it finished, so there is no report.";
  return "No report was written for this call.";
}

export default async function HistoryPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: calls } = await supabase
    .from("calls")
    .select("id, scene_id, status, started_at, duration_sec")
    .order("started_at", { ascending: false })
    .limit(50);

  const ids = (calls ?? []).map((call) => call.id);
  const { data: reports } = ids.length
    ? await supabase.from("reports").select("call_id, status, stars, report").in("call_id", ids)
    : { data: [] as { call_id: string; status: string; stars: number; report: unknown }[] };

  const byCall = new Map((reports ?? []).map((row) => [row.call_id as string, row]));

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-neutral-900">Your calls</h1>
        <Link href="/scenes" className="text-sm text-neutral-600 underline">
          Practise
        </Link>
      </div>

      {(!calls || calls.length === 0) ? (
        <p className="mt-6 text-sm text-neutral-600">
          No calls yet. Pick a scene and start talking - it takes three to five minutes.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-neutral-200">
          {calls.map((call) => {
            const scene = getScene(call.scene_id as string);
            const report = byCall.get(call.id as string);
            const summary =
              report && report.status === "ready"
                ? ((report.report as { report?: { summary?: string } } | null)?.report?.summary ?? "")
                : "";
            return (
              <li key={call.id as string} className="py-3">
                <Link href={`/reports/${call.id}`} className="block">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-neutral-900">
                      {scene?.title ?? (call.scene_id as string)}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {new Date(call.started_at as string).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                      {call.duration_sec ? ` - ${Math.round((call.duration_sec as number) / 60)} min` : ""}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-neutral-600">
                    {historyLine(report, call.status as string)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {calls && calls.length > 0 ? <DeleteHistory /> : null}
    </main>
  );
}
