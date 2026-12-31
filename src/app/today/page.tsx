import Link from "next/link";
import { redirect } from "next/navigation";
import { Kullu } from "@/components/Kullu";
import { dayView, primaryAction, type DayFacts, type Target } from "@/lib/today/day";
import { litCount, weekStrip } from "@/lib/today/week";
import { pathView, type PathLesson } from "@/lib/path/state";
import { minutesLeft, shortDate } from "@/lib/plan/view";
import { wallView } from "@/lib/plan/offer";
import { comebackView } from "@/lib/today/comeback";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Every day in this product is the date in India (plan 5.3), so the server decides it. */
function istToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}


interface LessonRow {
  chapter: number;
  position: number;
  status: string;
  best_stars: number | null;
  best_score: number | null;
  scene: { title?: string; persona?: { name?: string }; minutes?: number } | null;
}

const WEEKDAY = ["M", "T", "W", "T", "F", "S", "S"];

function Cup({ state }: { state: "lit" | "rest" | "today" | "future" }) {
  const body = state === "lit" || state === "today" ? "#c1653c" : state === "rest" ? "transparent" : "#dfe3ea";
  const steam = state === "lit" || state === "today" ? "#ffab1a" : state === "rest" ? "#c1653c" : "#dfe3ea";
  return (
    <svg viewBox="0 0 40 46" className="h-9 w-8" aria-hidden>
      <g stroke={steam} strokeWidth="2.4" strokeLinecap="round" fill="none" strokeDasharray={state === "rest" ? "2 2" : undefined}>
        <path d="M14 12c-2-2-2-4 0-6" />
        <path d="M20 10c-2-3-2-5 0-7" />
        <path d="M26 12c2-2 2-4 0-6" />
      </g>
      <path
        d="M10 18h20l-1.6 16a4 4 0 0 1-4 3.4H15.6a4 4 0 0 1-4-3.4z"
        fill={body}
        stroke={state === "rest" ? "#c1653c" : "none"}
        strokeWidth="1.6"
        strokeDasharray={state === "rest" ? "3 2" : undefined}
      />
      <path d="M6 22c-3 1-4 4-2 6 1.4 1.6 4 1.6 6 .8" fill="none" stroke={body} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M34 22c3 1 4 4 2 6-1.4 1.6-4 1.6-6 .8" fill="none" stroke={body} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function StepIcon({ name, active }: { name: "warmup" | "call" | "fixes"; active: boolean }) {
  const fill = active ? "#ffab1a" : "#e8ecf2";
  const ink = active ? "#1f2a44" : "#6b7690";
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-full" style={{ background: fill }}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {name === "warmup" ? (
          <>
            <path d="M6 8h12l-1 10a2 2 0 0 1-2 1.8H9A2 2 0 0 1 7 18z" />
            <path d="M9 5c-.6-1 0-2 1-2" />
            <path d="M13 5c-.6-1 0-2 1-2" />
          </>
        ) : name === "call" ? (
          <path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
        ) : (
          <>
            <path d="M14 4a4 4 0 0 1 4 4l-9 9-4 1 1-4z" />
            <path d="M4 21h16" />
          </>
        )}
      </svg>
    </span>
  );
}

export default async function TodayPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/today");

  const admin = createSupabaseAdminClient();
  const today = istToday();
  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [profileRes, progressRes, callsRes, streakRes, lessonsRes, entRes, usageRes, dueRes, allCallsRes, xpRes, lifetimeRes] =
    await Promise.all([
      admin.from("profiles").select("display_name, daily_target, onboarded_at").eq("user_id", user.id).maybeSingle(),
      admin
        .from("daily_progress")
        .select("day, target, warmup_done, call_done, fixes_done, target_met, best_score")
        .eq("user_id", user.id)
        .gte("day", today.slice(0, 8) + "01")
        .order("day", { ascending: false })
        .limit(40),
      admin.from("calls").select("id, status, kind, lesson_id").eq("user_id", user.id).gte("started_at", `${today}T00:00:00+05:30`),
      admin.from("streaks").select("current, longest, last_day, rest_days").eq("user_id", user.id).maybeSingle(),
      admin
        .from("lessons")
        .select("chapter, position, status, best_stars, best_score, scene")
        .eq("user_id", user.id)
        .order("chapter", { ascending: true })
        .order("position", { ascending: true }),
      admin
        .from("entitlements")
        .select("plan, starts_at, ends_at, seconds_per_30d")
        .eq("user_id", user.id)
        .order("ends_at", { ascending: false })
        .limit(1),
      admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id).gte("started_at", monthAgo),
      admin
        .from("review_cards")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .lt("box", 6)
        .or(`due_on.is.null,due_on.lte.${today}`),
      admin.from("calls").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "completed"),
      admin.from("xp_events").select("xp").eq("user_id", user.id),
      admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
    ]);

  const profile = profileRes.data;
  const todayRow = (progressRes.data ?? []).find((row) => row.day === today) ?? null;
  const todaysCalls = callsRes.data ?? [];
  const streak = streakRes.data;
  const lessons = (lessonsRes.data ?? []) as unknown as LessonRow[];
  const entitlement = (entRes.data ?? [])[0] ?? null;
  const completedCalls = allCallsRes.count ?? 0;
  const xp = (xpRes.data ?? []).reduce((sum, row) => sum + (row.xp ?? 0), 0);

  const reportRows = todaysCalls.length
    ? (await admin.from("reports").select("call_id, status").in("call_id", todaysCalls.map((call) => call.id))).data ?? []
    : [];
  const reportFor = (callId: string) => reportRows.find((row) => row.call_id === callId)?.status ?? null;
  const finishedCall = todaysCalls.find((call) => call.status === "completed") ?? null;
  const reportPending = Boolean(finishedCall) && reportFor(finishedCall!.id) === null;
  const reportFailed = Boolean(finishedCall) && reportFor(finishedCall!.id) === "failed";

  const path = pathView(
    lessons.map(
      (lesson): PathLesson => ({
        chapter: lesson.chapter,
        position: lesson.position,
        sceneId: lesson.scene?.title ?? "",
        status: lesson.status as PathLesson["status"],
        bestStars: lesson.best_stars ?? 0,
        bestScore: lesson.best_score ?? null,
      }),
    ),
  );
  const nextLesson = path.next
    ? lessons.find((lesson) => lesson.chapter === path.next!.chapter && lesson.position === path.next!.position) ?? null
    : null;
  const persona = nextLesson?.scene?.persona?.name ?? "Kullu";

  const usedSeconds = (usageRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0);
  const leftMinutes = entitlement ? minutesLeft(Math.max(0, entitlement.seconds_per_30d - usedSeconds)) : null;
  const planEnded = Boolean(entitlement) && new Date(entitlement!.ends_at).getTime() < now.getTime();
  const isMember = Boolean(entitlement) && !planEnded;

  // The free minutes are spent once, for good, so the wall reads the lifetime total
  // rather than the rolling month the header shows a member.
  const lifetimeSeconds = (lifetimeRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0);
  const wall = wallView({
    usedSeconds: lifetimeSeconds,
    member: isMember,
    ended: planEnded,
    planMinutesLeft: leftMinutes,
  });

  const facts: DayFacts = {
    target: (profile?.daily_target === "light" ? "light" : "full") as Target,
    warmupDone: Boolean(todayRow?.warmup_done),
    callDone: Boolean(todayRow?.call_done),
    fixesDone: Boolean(todayRow?.fixes_done),
    reportPending,
    reportFailed,
    fixesAvailable: dueRes.count ?? 0,
    nextRoom:
      nextLesson && nextLesson.scene
        ? {
            title: nextLesson.scene.title ?? "The next open room",
            persona,
            minutes: nextLesson.scene.minutes ?? 4,
          }
        : undefined,
    nextFloorBuilding: !path.next && !path.finished,
    noCallMinutes: isMember && leftMinutes !== null && leftMinutes <= 0,
    planEnded,
    notPlaced: completedCalls === 0,
  };

  const view = dayView(facts);
  const action = primaryAction(view, facts);

  const litDays = (progressRes.data ?? []).filter((row) => row.warmup_done || row.call_done).map((row) => row.day);
  const comeback = comebackView({ today, lastDay: streak?.last_day ?? null, litDays });
  const strip = weekStrip({ today, litDays, restDays: [] });
  const lit = litCount(strip);

  const hrefFor = (name: string): string => {
    if (name === "warmup") return "/practise/warmup";
    if (name === "fixes") return "/practise/fixes";
    if (facts.notPlaced) return "/scenes";
    if (nextLesson) return `/call/${encodeURIComponent(nextLesson.scene?.title ?? "")}`;
    return "/scenes";
  };

  const name = profile?.display_name ?? "";
  // With the minutes gone the greeting must not promise a call. The wall above says
  // the same thing in more words; this is the one line the person reads first.
  const bubble = wall.state === "wall"
    ? `Your calls are paused${name ? `, ${name}` : ""}. Warm ups still count, and they are free.`
    : facts.notPlaced
    ? `Hi${name ? ` ${name}` : ""}! Start with a two minute call. It sets your level.`
    : view.met
      ? `Done for today${todayRow?.best_score != null ? `, score ${todayRow.best_score}` : ""}. Well done.`
      : facts.target === "light"
        ? `Hi${name ? ` ${name}` : ""}! Just one call today, with ${persona}.`
        : `Hi${name ? ` ${name}` : ""}! A 2 minute warm up, then ${persona} wants a word.`;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-2">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="flex items-center gap-1.5 text-[15px] font-bold text-navy">
            <Cup state="lit" />
            {streak?.current ?? 0}
          </span>
          <span className="flex items-center gap-1.5 text-[15px] font-bold text-navy">
            <svg viewBox="0 0 24 24" className="size-5" fill="#2459d6" aria-hidden>
              <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" />
            </svg>
            {xp}
          </span>
          <span className="flex items-center gap-1.5 text-[15px] font-bold text-navy">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="#0b7f73" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
            </svg>
            {leftMinutes === null ? "Free" : `${leftMinutes} min`}
          </span>
        </div>

        <div className="flex items-start gap-2 px-4 pt-5">
          <Kullu className="h-auto w-[86px] shrink-0" />
          <p className="mt-2 rounded-2xl border border-line px-4 py-3 text-[16px] font-semibold leading-6 text-navy">
            {bubble}
          </p>
        </div>

        {wall.state === "wall" || wall.state === "ended" ? (
          <section className="mx-4 mt-4 rounded-[24px] border border-marigold/60 bg-warn-bg px-4 py-4">
            <p className="font-display text-[17px] font-bold leading-6 text-navy">{wall.headline}</p>
            <p className="mt-1 text-[14px] leading-5 text-muted">{wall.lines[0]}</p>
            <Link
              href="/upgrade"
              className="mt-3 flex min-h-12 items-center justify-center rounded-2xl bg-marigold text-[16px] font-bold text-navy shadow-[0_4px_0_0_var(--color-marigold-deep)]"
            >
              See the plan
            </Link>
          </section>
        ) : null}

        {comeback.show ? (
          <section className="mx-4 mt-4 rounded-[24px] border border-teal/40 bg-teal-soft px-4 py-3">
            <p className="font-display text-[17px] font-bold text-navy">{comeback.headline}</p>
            <p className="mt-1 text-[14px] leading-5 text-muted">{comeback.line}</p>
          </section>
        ) : null}

        <section className="mx-4 mt-5 rounded-[24px] border border-line p-4">
          <div className="flex items-baseline justify-between">
            <h1 className="font-display text-[22px] font-extrabold text-navy">Today&apos;s target</h1>
            <span className="text-[15px] font-bold text-navy">
              {view.done} of {view.of}
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-marigold" style={{ width: `${view.of ? (view.done / view.of) * 100 : 0}%` }} />
          </div>

          <ul className="mt-4 space-y-3">
            {view.steps.map((step) => (
              <li key={step.name} className="flex items-start gap-3">
                <StepIcon name={step.name} active={view.next?.name === step.name} />
                <div>
                  <p className="text-[18px] font-bold text-navy">{step.label}</p>
                  <p className="text-[15px] text-muted">{step.detail}</p>
                </div>
              </li>
            ))}
          </ul>

          {action ? (
            <Link
              href={hrefFor(view.next?.name ?? "")}
              className="mt-5 flex min-h-14 items-center justify-center rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
            >
              {action}
            </Link>
          ) : (
            <p className="mt-4 text-center text-[15px] text-muted">
              Done for today.{" "}
              <Link href="/scenes" className="text-blue underline">
                Want more?
              </Link>
            </p>
          )}
        </section>

        <section className="mx-4 mt-4 rounded-[24px] border border-line px-4 py-3">
          <div className="flex items-end justify-between">
            {strip.map((day, index) => (
              <div key={day.date} className="flex flex-col items-center gap-1">
                <Cup state={day.mark === "lit" ? "lit" : day.mark === "rest" ? "rest" : day.mark === "today" ? "today" : "future"} />
                <span className="text-[13px] font-semibold text-muted">{WEEKDAY[index]}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-center text-[15px] font-semibold text-navy">
            {lit} day{lit === 1 ? "" : "s"} lit
            {streak && streak.rest_days > 0 ? ` and ${streak.rest_days} rest day${streak.rest_days === 1 ? "" : "s"} saved` : ""}
          </p>
        </section>

        {leftMinutes !== null && leftMinutes <= 30 ? (
          <p className="mt-3 px-5 text-center text-[14px] text-muted">
            {leftMinutes > 0
              ? `${leftMinutes} call minutes left until ${shortDate(entitlement!.ends_at.slice(0, 10))}`
              : `Your plan ended on ${shortDate(entitlement!.ends_at.slice(0, 10))}. Your path and cards are saved.`}
          </p>
        ) : null}

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today", active: true, icon: "home" },
            { label: "Path", href: "/path", active: false, icon: "path" },
            { label: "Phrases", href: "/phrases", active: false, icon: "bookmark" },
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
                  <>
                    <path d="M5 19V10M12 19V5M19 19v-6" />
                  </>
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
