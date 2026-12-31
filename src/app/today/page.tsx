import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Window, type WindowState } from "@/components/ui/Window";
import { dayView, primaryAction, type DayFacts, type Target } from "@/lib/today/day";
import { daysLitLine, litCount, restReadyLine, weekStrip } from "@/lib/today/week";
import { pathView, type PathLesson } from "@/lib/path/state";
import { minutesLeft, shortDate } from "@/lib/plan/view";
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

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function stripState(mark: string): WindowState {
  if (mark === "lit") return "lit";
  if (mark === "rest") return "rest";
  if (mark === "today") return "today";
  if (mark === "future") return "dark";
  return "dark";
}

interface LessonRow {
  chapter: number;
  position: number;
  status: string;
  best_stars: number | null;
  best_score: number | null;
  scene: { title?: string; persona?: { name?: string }; minutes?: number } | null;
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

  const [profileRes, progressRes, callsRes, streakRes, lessonsRes, entRes, usageRes, dueRes, allCallsRes] =
    await Promise.all([
      admin
        .from("profiles")
        .select("display_name, daily_target, onboarded_at")
        .eq("user_id", user.id)
        .maybeSingle(),
      admin
        .from("daily_progress")
        .select("day, target, warmup_done, call_done, fixes_done, target_met, best_score")
        .eq("user_id", user.id)
        .gte("day", today.slice(0, 8) + "01")
        .order("day", { ascending: false })
        .limit(40),
      admin
        .from("calls")
        .select("id, status, kind, lesson_id")
        .eq("user_id", user.id)
        .gte("started_at", `${today}T00:00:00+05:30`),
      admin
        .from("streaks")
        .select("current, longest, last_day, rest_days")
        .eq("user_id", user.id)
        .maybeSingle(),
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
      admin
        .from("usage_ledger")
        .select("reserved_sec, billed_sec")
        .eq("user_id", user.id)
        .gte("started_at", monthAgo),
      admin
        .from("review_cards")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .lt("box", 6)
        .or(`due_on.is.null,due_on.lte.${today}`),
      admin
        .from("calls")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "completed"),
    ]);

  const profile = profileRes.data;
  const todayRow = (progressRes.data ?? []).find((row) => row.day === today) ?? null;
  const todaysCalls = callsRes.data ?? [];
  const streak = streakRes.data;
  const lessons = (lessonsRes.data ?? []) as unknown as LessonRow[];
  const entitlement = (entRes.data ?? [])[0] ?? null;
  const completedCalls = allCallsRes.count ?? 0;

  const reportRows = todaysCalls.length
    ? (
        await admin
          .from("reports")
          .select("call_id, status")
          .in(
            "call_id",
            todaysCalls.map((call) => call.id),
          )
      ).data ?? []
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

  const usedSeconds = (usageRes.data ?? []).reduce(
    (sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0),
    0,
  );
  const leftMinutes = entitlement ? minutesLeft(Math.max(0, entitlement.seconds_per_30d - usedSeconds)) : null;
  const planEnded = Boolean(entitlement) && new Date(entitlement!.ends_at).getTime() < now.getTime();
  const isMember = Boolean(entitlement) && !planEnded;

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
            persona: nextLesson.scene.persona?.name ?? "Kullu",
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

  const litDays = (progressRes.data ?? [])
    .filter((row) => row.warmup_done || row.call_done)
    .map((row) => row.day);
  const strip = weekStrip({ today, litDays, restDays: [] });
  const doneToday = view.met;

  const hrefFor = (name: string): string => {
    if (name === "warmup") return "/practise/warmup";
    if (name === "fixes") return "/practise/fixes";
    if (facts.notPlaced) return "/scenes";
    if (nextLesson) return `/call/${encodeURIComponent(nextLesson.scene?.title ?? "")}`;
    return "/scenes";
  };

  const atRisk =
    !doneToday &&
    !facts.notPlaced &&
    Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date())) >= 18;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold leading-7 text-navy">
          {greeting()}
          {profile?.display_name ? `, ${profile.display_name}` : ""}
        </h1>
        <Chip tone="neutral">{view.met ? "Done" : `${view.done} of ${view.of}`}</Chip>
      </header>

      <section aria-label="This week">
        <div className="grid grid-cols-7 gap-1.5">
          {strip.map((day) => (
            <Window key={day.date} state={stripState(day.mark)} label={day.weekday}>
              {day.weekday.slice(0, 1)}
            </Window>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted">
          {daysLitLine(litCount(strip))}
          {streak && streak.rest_days > 0 ? ` · ${restReadyLine(streak.rest_days)}` : ""}
        </p>
      </section>

      {facts.notPlaced ? (
        <Card className="p-5">
          <p className="text-lg font-semibold text-navy">Start with a two minute call. It sets your level.</p>
          <Link
            href="/scenes"
            className="mt-4 block rounded-card bg-blue px-4 py-3 text-center text-sm font-semibold text-white"
          >
            Start your first call
          </Link>
        </Card>
      ) : (
        <Card className="p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">
              Today: {view.done} of {view.of} done
            </h2>
            {doneToday ? <Chip tone="done">Done for today</Chip> : null}
          </div>

          <ul className="mt-4 flex flex-col divide-y divide-line">
            {view.steps.map((step) => (
              <li key={step.name} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-navy">{step.label}</p>
                  <p className="text-sm text-muted">{step.detail}</p>
                </div>
                <Chip tone={step.state === "done" ? "done" : step.state === "open" ? "open" : "neutral"}>
                  {step.state === "done" ? "Done" : step.state === "open" ? "Open" : "Later"}
                </Chip>
              </li>
            ))}
          </ul>

          {doneToday ? (
            <p className="mt-4 text-sm text-muted">
              Done for today.
              {todayRow?.best_score !== null && todayRow?.best_score !== undefined
                ? ` Score ${todayRow.best_score}.`
                : ""}{" "}
              <Link href="/scenes" className="text-blue underline">
                Want more?
              </Link>
            </p>
          ) : action ? (
            <Link
              href={hrefFor(view.next?.name ?? "")}
              className="mt-4 block rounded-card bg-blue px-4 py-3 text-center text-sm font-semibold text-white"
            >
              {action}
            </Link>
          ) : null}

          {atRisk ? (
            <p className="mt-3 text-sm text-muted">One warm up keeps tonight&apos;s window lit. 2 minutes.</p>
          ) : null}
          {streak && streak.current === 0 && streak.longest > 0 && !facts.notPlaced ? (
            <p className="mt-3 text-sm text-muted">
              Welcome back. Your longest run is {streak.longest} days. Today starts a new one.
            </p>
          ) : null}
          {reportFailed ? (
            <p className="mt-3 text-sm text-bad">
              Your report didn&apos;t finish.{" "}
              <Link href="/scenes" className="underline">
                Try again
              </Link>
            </p>
          ) : null}
        </Card>
      )}

      <Card className="p-5">
        <p className="text-sm text-muted">Where you are</p>
        <p className="mt-1 text-base font-medium text-navy">
          {path.next
            ? `Building 1, floor ${path.next.chapter}, room ${path.next.position} of 4`
            : path.finished
              ? "Building 1 is finished"
              : "Your next floor is being built"}
        </p>
      </Card>

      {leftMinutes !== null && leftMinutes <= 30 ? (
        <p className="text-sm text-muted">
          {leftMinutes > 0
            ? `${leftMinutes} call minutes left until ${shortDate(entitlement!.ends_at.slice(0, 10))}`
            : `Your plan ended on ${shortDate(entitlement!.ends_at.slice(0, 10))}. Your path and cards are saved.`}
        </p>
      ) : null}
    </main>
  );
}
