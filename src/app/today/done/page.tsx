import Link from "next/link";
import { redirect } from "next/navigation";
import { dayComplete, weekStrip } from "@/lib/today/week";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function istToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Day complete (plan 10.8; screens PDF pages 88 to 90).
 *
 * The day's own numbers: XP earned today, the best score, how many things were
 * fixed, the week, the streak, and what tomorrow holds. Nothing is invented: with
 * no call today the score cell says so.
 */
export default async function DayDonePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/today/done");

  const admin = createSupabaseAdminClient();
  const today = istToday();

  const [progressRes, scoresRes, cardsRes, streakRes, lessonsRes] = await Promise.all([
    admin
      .from("daily_progress")
      .select("day, xp, best_score, warmup_done, call_done, fixes_done")
      .eq("user_id", user.id)
      .gte("day", today.slice(0, 8) + "01"),
    admin.from("call_scores").select("day, score").eq("user_id", user.id),
    admin.from("review_cards").select("id, created_at").eq("user_id", user.id).gte("created_at", `${today}T00:00:00+05:30`),
    admin.from("streaks").select("current, longest").eq("user_id", user.id).maybeSingle(),
    admin
      .from("lessons")
      .select("chapter, position, status, scene")
      .eq("user_id", user.id)
      .order("chapter", { ascending: true })
      .order("position", { ascending: true }),
  ]);

  const rows = progressRes.data ?? [];
  const todayRow = rows.find((row) => row.day === today) ?? null;
  const litDays = rows.filter((row) => row.warmup_done || row.call_done).map((row) => row.day);
  const score = (scoresRes.data ?? []).find((row) => row.day === today)?.score ?? null;
  const fixed = (cardsRes.data ?? []).length;
  const streak = streakRes.data;

  const lessons = (lessonsRes.data ?? []) as unknown as { status: string; scene: { title?: string; persona?: { name?: string } } | null }[];
  const nextLesson = lessons.find((lesson) => lesson.status === "open") ?? null;

  const view = dayComplete({
    today,
    litDays,
    restDays: [],
    score: (score as number | null) ?? null,
    nextRoomTitle: nextLesson?.scene?.title ?? null,
    dayInRun: streak?.current ?? 0,
    longestRun: streak?.longest ?? 0,
  });
  const strip = weekStrip({ today, litDays, restDays: [] });

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card px-5 pb-6 pt-10">
        <h1 className="text-center font-display text-[30px] font-extrabold text-navy">Day complete!</h1>

        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            { label: "XP today", value: String(todayRow?.xp ?? 0) },
            { label: "Score", value: score === null ? "No call" : String(score) },
            { label: "Fixed", value: String(fixed) },
          ].map((cell) => (
            <div key={cell.label} className="rounded-2xl border border-line p-3 text-center">
              <p className="text-[11px] uppercase tracking-wide text-muted">{cell.label}</p>
              <p className="mt-1 font-display text-[20px] font-extrabold text-navy">{cell.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex items-end justify-between">
          {strip.map((day, index) => (
            <div key={day.date} className="flex flex-col items-center gap-1">
              <span
                className={`size-6 rounded-md ${day.mark === "lit" ? "bg-[#c1653c]" : day.mark === "today" ? "border-2 border-blue" : "bg-[#e8ecf2]"}`}
                aria-hidden
              />
              <span className="text-[12px] font-semibold text-muted">{["M", "T", "W", "T", "F", "S", "S"][index]}</span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-center text-[15px] font-semibold text-navy">{view.daysLit}</p>
        {streak ? <p className="mt-1 text-center text-[15px] text-muted">{streak.current} day streak</p> : null}

        <p className="mt-6 text-center text-[15px] text-muted">{view.tomorrow}</p>
        {view.milestone ? <p className="mt-2 text-center text-[15px] font-semibold text-teal">{view.milestone} day milestone</p> : null}

        <Link
          href="/today"
          className="mt-auto flex min-h-14 items-center justify-center rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
        >
          Done
        </Link>
      </div>
    </main>
  );
}
