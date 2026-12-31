import Link from "next/link";
import { redirect } from "next/navigation";
import { Kullu } from "@/components/Kullu";
import { pathView, type PathLesson } from "@/lib/path/state";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The building's goal, from the plan's first building (10.4). */
const GOAL = "Speak up at work and be understood the first time";

interface LessonRow {
  chapter: number;
  position: number;
  status: string;
  best_stars: number | null;
  best_score: number | null;
  scene: { title?: string; persona?: { name?: string }; minutes?: number } | null;
}

function StatBar({ streak, xp, minutes }: { streak: number; xp: number; minutes: number | null }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-5 py-3">
      <span className="flex items-center gap-1.5 text-[15px] font-bold text-navy">
        <span aria-hidden className="inline-block size-4 rounded-b-md rounded-t-sm bg-[#c1653c]" />
        {streak}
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
        {minutes === null ? "Free" : `${minutes} min`}
      </span>
    </div>
  );
}

function Node({ room, title }: { room: { status: string; isFinale: boolean }; title: string }) {
  const locked = room.status === "locked" || room.status === "missing";
  const done = room.status === "done";
  const background = locked ? "#e8ecf2" : done ? "#0b7f73" : "#0b7f73";
  const ink = locked ? "#6b7690" : "#ffffff";
  return (
    <div className="flex items-center gap-3">
      <span
        className={`flex size-14 shrink-0 items-center justify-center rounded-full ${room.isFinale ? "rounded-[20px]" : ""}`}
        style={{ background }}
      >
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {locked ? (
            <>
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </>
          ) : done ? (
            <path d="M5 13l4 4 10-10" />
          ) : room.isFinale ? (
            <>
              <rect x="3" y="7" width="18" height="12" rx="2" />
              <path d="M9 7V5h6v2" />
            </>
          ) : (
            <path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
          )}
        </svg>
      </span>
      <div>
        <p className="text-[16px] font-semibold leading-5 text-navy">{title}</p>
        {room.isFinale ? <p className="text-[13px] font-semibold text-muted">Corner office</p> : null}
      </div>
    </div>
  );
}

export default async function PathPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/path");

  const admin = createSupabaseAdminClient();
  const [lessonsRes, streakRes, xpRes, entRes, usageRes] = await Promise.all([
    admin
      .from("lessons")
      .select("chapter, position, status, best_stars, best_score, scene")
      .eq("user_id", user.id)
      .order("chapter", { ascending: true })
      .order("position", { ascending: true }),
    admin.from("streaks").select("current").eq("user_id", user.id).maybeSingle(),
    admin.from("xp_events").select("xp").eq("user_id", user.id),
    admin.from("entitlements").select("ends_at, seconds_per_30d").eq("user_id", user.id).order("ends_at", { ascending: false }).limit(1),
    admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
  ]);

  const lessons = (lessonsRes.data ?? []) as unknown as LessonRow[];
  const view = pathView(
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
  const xp = (xpRes.data ?? []).reduce((sum, row) => sum + (row.xp ?? 0), 0);
  const entitlement = (entRes.data ?? [])[0] ?? null;
  const used = (usageRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0);
  const minutes = entitlement ? Math.max(0, Math.round((entitlement.seconds_per_30d - used) / 60)) : null;

  const titleOf = (chapter: number, position: number): string =>
    lessons.find((lesson) => lesson.chapter === chapter && lesson.position === position)?.scene?.title ?? `Room ${position}`;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-2">
        <StatBar streak={streakRes.data?.current ?? 0} xp={xp} minutes={minutes} />

        <div className="px-5 pt-4">
          <p className="text-[14px] font-semibold text-muted">Building 1</p>
          <h1 className="mt-1 font-display text-[24px] font-extrabold leading-7 text-navy">{GOAL}</h1>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto px-5 pb-4">
          {view.floors.length === 0 ? (
            <div className="mt-6 rounded-[24px] border border-line p-5 text-center">
              <p className="font-display text-[19px] font-bold text-navy">Your next floor is being built</p>
              <p className="mt-2 text-[15px] leading-6 text-muted">
                The rooms for this floor are made from your last calls. Make one and they appear here.
              </p>
              <Link
                href="/scenes"
                className="mt-4 flex min-h-12 items-center justify-center rounded-2xl bg-marigold text-[16px] font-bold text-navy shadow-[0_5px_0_0_var(--color-marigold-deep)]"
              >
                Make a call
              </Link>
            </div>
          ) : (
            view.floors.map((floor) => (
              <section key={floor.chapter} className="mb-5">
                <div className="flex items-center justify-between rounded-2xl bg-teal px-4 py-3 text-white">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-white/80">Floor {floor.chapter}</p>
                    <p className="font-display text-[18px] font-extrabold">Floor {floor.chapter}</p>
                  </div>
                  <span className="text-[15px] font-bold">
                    {floor.done} of {floor.rooms.length}
                  </span>
                </div>

                <div className="relative mt-4 space-y-4 pl-2">
                  {floor.rooms.map((room) => (
                    <Node key={room.position} room={room} title={titleOf(floor.chapter, room.position)} />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>

        <div className="pointer-events-none flex justify-end px-5">
          <Kullu className="h-auto w-[70px] opacity-90" />
        </div>

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today", active: false, icon: "home" },
            { label: "Path", href: "/path", active: true, icon: "path" },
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
