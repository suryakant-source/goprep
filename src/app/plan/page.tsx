import Link from "next/link";
import { redirect } from "next/navigation";
import { planView, type Entitlement, type PlanName } from "@/lib/plan/view";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The free minutes a new account starts with (plan 11.4). */
const FREE_SECONDS = 600;

function istToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Plan (plan 10.11). The PDF has no page for this screen, so the plan's own words
 * are the reference: free minutes left and what a plan adds, or the plan, its end
 * date and the bar. No countdowns, no crossed-out prices, no pop-ups.
 */
export default async function PlanPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/plan");

  const admin = createSupabaseAdminClient();
  const [entRes, usageRes] = await Promise.all([
    admin
      .from("entitlements")
      .select("plan, starts_at, ends_at, seconds_per_30d")
      .eq("user_id", user.id)
      .order("ends_at", { ascending: false })
      .limit(1),
    admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
  ]);

  const row = (entRes.data ?? [])[0] ?? null;
  const entitlement: Entitlement | null = row
    ? {
        plan: row.plan as PlanName,
        startsAt: row.starts_at as string,
        endsAt: row.ends_at as string,
        secondsPer30d: row.seconds_per_30d as number,
      }
    : null;

  const usedSeconds = (usageRes.data ?? []).reduce((sum, entry) => sum + (entry.billed_sec ?? entry.reserved_sec ?? 0), 0);
  const view = planView({
    entitlement,
    usedSeconds,
    freeSecondsLeft: Math.max(0, FREE_SECONDS - usedSeconds),
    today: istToday(),
  });

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-4">
        <div className="flex-1 px-5 pt-5">
          <h1 className="font-display text-[24px] font-extrabold text-navy">Your plan</h1>

          <section className="mt-4 rounded-[24px] border border-line p-5">
            <p className="font-display text-[20px] font-bold leading-7 text-navy">{view.headline}</p>

            {view.bar ? (
              <>
                <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-teal" style={{ width: `${Math.round(view.bar.fraction * 100)}%` }} />
                </div>
                <p className="mt-2 text-[14px] text-muted">
                  {view.bar.usedMinutes} of {view.bar.totalMinutes} minutes used, {view.bar.leftMinutes} left
                </p>
              </>
            ) : null}

            <ul className="mt-3 space-y-1.5">
              {view.lines.map((line) => (
                <li key={line} className="text-[15px] leading-6 text-muted">
                  {line}
                </li>
              ))}
            </ul>

            {view.action ? (
              <a
                href={view.action.href}
                className="mt-5 flex min-h-14 items-center justify-center rounded-2xl bg-marigold text-[17px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
              >
                {view.action.label}
              </a>
            ) : null}

            {view.renew ? (
              <p className="mt-3 text-center text-[13px] text-muted">
                Renewed already? Sign in to CareerMonke again and this page picks up the new date.
              </p>
            ) : null}
          </section>
        </div>

        <nav className="mt-auto flex items-center justify-around border-t border-line px-2 pt-2">
          {[
            { label: "Today", href: "/today" },
            { label: "Path", href: "/path" },
            { label: "Phrases", href: "/phrases" },
            { label: "Progress", href: "/progress" },
          ].map((tab) => (
            <Link key={tab.label} href={tab.href} className="px-3 py-1 text-[12px] font-semibold text-muted">
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
