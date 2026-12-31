import Link from "next/link";
import { redirect } from "next/navigation";
import { scoreTrend, skillBars, totalLines, type ScoredCall } from "@/lib/progress/view";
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
 * Progress (plan 10.10; screens PDF pages 95 to 99).
 *
 * The score line for the last thirty days, the skill that needs the most work,
 * the skill bars and the four totals. Everything is read from the person's own
 * calls and cards; nothing is estimated.
 */
export default async function ProgressPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/progress");

  const admin = createSupabaseAdminClient();
  const today = istToday();

  const [scoresRes, skillsRes, callsRes, cardsRes, streakRes, xpRes, entRes, usageRes] = await Promise.all([
    admin.from("call_scores").select("day, score").eq("user_id", user.id).order("day", { ascending: true }),
    admin.from("skill_state").select("skill, rating, samples").eq("user_id", user.id),
    admin.from("calls").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "completed"),
    admin.from("review_cards").select("box").eq("user_id", user.id),
    admin.from("streaks").select("current, longest").eq("user_id", user.id).maybeSingle(),
    admin.from("xp_events").select("xp").eq("user_id", user.id),
    admin.from("entitlements").select("ends_at, seconds_per_30d").eq("user_id", user.id).order("ends_at", { ascending: false }).limit(1),
    admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
  ]);

  const scores: ScoredCall[] = (scoresRes.data ?? []).map((row) => ({ day: row.day as string, score: row.score as number }));
  const trend = scoreTrend(scores, today);

  const ratings: Record<string, { rating: number; samples: number }> = {};
  for (const row of skillsRes.data ?? []) {
    ratings[row.skill as string] = { rating: Number(row.rating), samples: row.samples as number };
  }
  const { bars: allBars, sentence } = skillBars(ratings as Parameters<typeof skillBars>[0]);
  const bars = allBars.filter((bar) => bar.rating > 0);

  const minutesSpoken = Math.round(
    (usageRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0) / 60,
  );
  const learned = (cardsRes.data ?? []).filter((row) => (row.box as number) >= 6).length;
  const totals = totalLines({
    calls: callsRes.count ?? 0,
    minutesSpoken,
    phrasesLearned: learned,
    longestRun: streakRes.data?.longest ?? 0,
  });

  const xp = (xpRes.data ?? []).reduce((sum, row) => sum + (row.xp ?? 0), 0);
  const entitlement = (entRes.data ?? [])[0] ?? null;
  const left = entitlement ? Math.max(0, Math.round((entitlement.seconds_per_30d - minutesSpoken * 60) / 60)) : null;

  const scored = trend.points.filter((point) => point.score !== null);
  const first = scored[0]?.score ?? null;
  const last = scored[scored.length - 1]?.score ?? null;
  const gained = first !== null && last !== null ? last - first : null;

  const width = 300;
  const height = 70;
  const line = trend.points
    .map((point, index) => (point.score === null ? null : `${(index / (trend.points.length - 1)) * width},${height - (point.score / 100) * height}`))
    .filter(Boolean)
    .join(" ");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-2">
        <div className="flex items-center justify-between border-b border-line px-5 py-3 text-[15px] font-bold text-navy">
          <span>{streakRes.data?.current ?? 0}</span>
          <span>{xp}</span>
          <span>{left === null ? "Free" : `${left} min`}</span>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pt-4">
          <h1 className="font-display text-[24px] font-extrabold text-navy">Progress</h1>

          {trend.average === null ? (
            <section className="mt-4 rounded-[24px] border border-line p-5 text-center">
              <p className="font-display text-[19px] font-bold text-navy">Not enough calls yet</p>
              <p className="mt-2 text-[15px] leading-6 text-muted">{trend.note}</p>
              <Link
                href="/scenes"
                className="mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl bg-marigold px-6 text-[16px] font-bold text-navy shadow-[0_5px_0_0_var(--color-marigold-deep)]"
              >
                Make a call
              </Link>
            </section>
          ) : (
            <section className="mt-4 rounded-[24px] border border-line p-4">
              <p className="text-[15px] font-semibold text-navy">
                {gained !== null && gained !== 0
                  ? `${gained > 0 ? "Up" : "Down"} ${Math.abs(gained)} points since your first call`
                  : trend.note}
              </p>
              <div className="mt-2 flex items-end gap-3">
                <p className="font-display text-[40px] font-extrabold leading-none text-navy">{trend.average}</p>
                <p className="pb-1 text-[14px] text-muted">{trend.note}</p>
              </div>
              <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full" aria-hidden>
                <polyline points={line} fill="none" stroke="#0b7f73" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              <div className="mt-1 flex justify-between text-[12px] text-muted">
                <span>First call</span>
                <span>Today</span>
              </div>
            </section>
          )}

          {bars.length > 0 ? (
            <section className="mt-4 rounded-[24px] border border-line p-4">
              {sentence ? <p className="text-[15px] font-semibold text-navy">{sentence}</p> : null}
              <ul className="mt-3 space-y-3">
                {bars.map((bar) => (
                  <li key={bar.label}>
                    <div className="flex justify-between text-[14px] font-semibold text-navy">
                      <span>{bar.label}</span>
                      <span>{bar.rating}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-teal" style={{ width: `${Math.max(0, Math.min(100, bar.rating))}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mt-4 grid grid-cols-2 gap-3 pb-4">
            {totals.map((total) => (
              <div key={total.label} className="rounded-2xl border border-line p-3">
                <p className="text-[12px] uppercase tracking-wide text-muted">{total.label}</p>
                <p className="mt-1 font-display text-[20px] font-extrabold text-navy">{total.value}</p>
              </div>
            ))}
          </section>
        </div>

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today", active: false, icon: "home" },
            { label: "Path", href: "/path", active: false, icon: "path" },
            { label: "Phrases", href: "/phrases", active: false, icon: "bookmark" },
            { label: "Progress", href: "/progress", active: true, icon: "bars" },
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
