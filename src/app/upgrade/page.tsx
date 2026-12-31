import Link from "next/link";
import { redirect } from "next/navigation";
import { Kullu } from "@/components/Kullu";
import {
  OFFER_TERMS,
  WHAT_A_PLAN_ADDS,
  WHAT_STAYS_FREE,
  offerAction,
  perThirtyDays,
  priced,
  rupees,
  wallView,
} from "@/lib/plan/offer";
import { PLANS_URL, minutesLeft } from "@/lib/plan/view";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { InterestButton } from "./InterestButton";

export const dynamic = "force-dynamic";

/**
 * The offer (the wall's own screen).
 *
 * This is the first rupee's screen, so it is built to be trusted rather than to
 * hurry anybody: the minutes are named, the terms are named, and the price is
 * either real or absent. Nothing counts down, nothing is crossed out, and no
 * number here is invented.
 */
export default async function UpgradePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/upgrade");

  const admin = createSupabaseAdminClient();
  const [entRes, usageRes] = await Promise.all([
    admin
      .from("entitlements")
      .select("plan, ends_at, seconds_per_30d")
      .eq("user_id", user.id)
      .order("ends_at", { ascending: false })
      .limit(1),
    admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
  ]);

  const entitlement = (entRes.data ?? [])[0] ?? null;
  const usedSeconds = (usageRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0);
  const endDay = entitlement ? String(entitlement.ends_at).slice(0, 10) : null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const member = Boolean(entitlement && endDay && endDay >= today);

  const view = wallView({
    usedSeconds,
    member,
    ended: Boolean(entitlement) && !member,
    planMinutesLeft: entitlement
      ? Math.max(0, minutesLeft(entitlement.seconds_per_30d as number) - Math.ceil(usedSeconds / 60))
      : null,
    endDay,
  });

  const action = offerAction();
  const known = priced();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-3 py-4">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card pb-6">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <Link href="/today" className="text-[15px] font-semibold text-blue">
            ‹ Today
          </Link>
          <span className="text-[13px] font-semibold text-muted">Your plan</span>
          <Link href="/plan" className="text-[15px] font-semibold text-blue">
            Details
          </Link>
        </div>

        <div className="flex flex-1 flex-col px-5 pt-5">
          <div className="flex items-start gap-2">
            <Kullu className="h-auto w-[64px] shrink-0" />
            <h1 className="mt-2 font-display text-[24px] font-extrabold leading-8 text-navy">{view.headline}</h1>
          </div>

          <ul className="mt-3 space-y-1.5">
            {view.lines.map((line) => (
              <li key={line} className="text-[15px] leading-6 text-muted">
                {line}
              </li>
            ))}
          </ul>

          {view.offer ? (
            <>
              <section className="mt-5 rounded-[24px] border border-line p-4">
                <h2 className="font-display text-[18px] font-bold text-navy">With a plan</h2>
                <ul className="mt-2 space-y-1">
                  {WHAT_A_PLAN_ADDS.map((line) => (
                    <li key={line} className="flex gap-2 text-[15px] leading-6 text-navy">
                      <span aria-hidden className="text-teal">
                        ✓
                      </span>
                      {line}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="mt-3 rounded-[24px] border border-line p-4">
                <h2 className="font-display text-[18px] font-bold text-navy">The terms</h2>
                <ul className="mt-2 divide-y divide-line">
                  {OFFER_TERMS.map((term) => {
                    const perMonth = perThirtyDays(term);
                    return (
                      <li key={term.id} className="flex items-baseline justify-between gap-3 py-2">
                        <div>
                          <p className="text-[16px] font-bold text-navy">{term.name}</p>
                          <p className="text-[13px] text-muted">
                            {term.minutes} minutes · {term.length}
                          </p>
                        </div>
                        <p className="text-right text-[15px] font-bold text-navy">
                          {term.price === null ? (
                            <span className="font-semibold text-muted">Price coming</span>
                          ) : (
                            <>
                              {rupees(term.price)}
                              {perMonth !== null && term.id !== "monthly" ? (
                                <span className="block text-[12px] font-semibold text-muted">{rupees(perMonth)} a month</span>
                              ) : null}
                            </>
                          )}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-[13px] leading-5 text-muted">
                  Nothing renews by itself. When a term ends the minutes stop and everything you made stays.
                </p>
              </section>

              <div className="mt-4">
                {known ? (
                  <a
                    href={PLANS_URL}
                    className="flex min-h-14 items-center justify-center rounded-2xl bg-marigold text-[17px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
                  >
                    {action.label}
                  </a>
                ) : (
                  <InterestButton term={action.term} />
                )}
              </div>
            </>
          ) : (
            <div className="mt-5">
              <Link
                href="/today"
                className="flex min-h-14 items-center justify-center rounded-2xl bg-marigold text-[17px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
              >
                Back to today
              </Link>
            </div>
          )}

          <section className="mt-5">
            <h2 className="text-[15px] font-bold text-navy">Free whatever happens</h2>
            <ul className="mt-1 space-y-0.5">
              {WHAT_STAYS_FREE.map((line) => (
                <li key={line} className="text-[14px] leading-6 text-muted">
                  {line}
                </li>
              ))}
            </ul>
          </section>

          <p className="mt-auto pt-4 text-center text-[12px] leading-5 text-muted">
            Questions about a payment? Reply to any mail from us and a person answers.
          </p>
        </div>
      </div>
    </main>
  );
}
