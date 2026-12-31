import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Kullu } from "@/components/Kullu";
import { FREE_MINUTES, OFFER_TERMS } from "@/lib/plan/offer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Speaking Coach — speak English at work, ten minutes a day",
  description:
    "A real voice conversation with an AI coach, then a report that names the sentence to fix. Twelve minutes of calls free, no card.",
};

/**
 * The landing page (the one page a stranger sees).
 *
 * The order is the funnel, learned from the product this is modelled on: the
 * promise, then the thing you can do without an account, then what a call actually
 * is, then the price, then the button again. One action on the whole page: start
 * the free minutes.
 *
 * What it does not do: no invented ratings, no user counts, no crossed-out price, no
 * countdown, no "unlimited". Every number below is one the app itself enforces.
 */
export default async function LandingPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/today");

  const monthly = OFFER_TERMS[0];

  return (
    <main className="min-h-dvh bg-ground">
      <div className="mx-auto w-full max-w-[720px] px-5 pb-16">
        <header className="flex items-center justify-between py-5">
          <span className="font-display text-[19px] font-extrabold text-navy">Speaking Coach</span>
          <Link href="/login" className="text-[15px] font-semibold text-blue">
            Sign in
          </Link>
        </header>

        <section className="pt-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-bold uppercase tracking-wide text-teal">A CareerMonke product</p>
              <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[40px] text-navy">
                Speak English at work, without freezing.
              </h1>
              <p className="mt-3 text-[17px] leading-7 text-muted">
                A real voice conversation with a coach who talks back, then a report that names the sentence to fix. Ten
                minutes a day. {FREE_MINUTES} minutes free, no card.
              </p>
            </div>
            <Kullu className="hidden h-auto w-[110px] shrink-0 sm:block" />
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <Link
              href="/login?next=/start"
              className="flex min-h-14 items-center justify-center rounded-2xl bg-marigold px-5 text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
            >
              Start free — {FREE_MINUTES} minutes
            </Link>
            <Link href="/play" className="text-center text-[15px] font-semibold text-blue underline">
              Or try the 60-second room, no sign-up
            </Link>
          </div>
          <p className="mt-2 text-center text-[13px] text-muted">Email code to sign in. No password to invent.</p>
        </section>

        <section className="mt-10 rounded-[24px] border border-line bg-card p-5">
          <h2 className="font-display text-[20px] font-bold text-navy">What a call is</h2>
          <ol className="mt-3 space-y-3">
            {[
              ["Warm up", "Five cards from your last calls. Two minutes, on a bus, no microphone."],
              ["The call", "Three to five minutes with Kullu, about a real situation: a stand-up, a customer, a review."],
              ["Fix it", "The report picks the exact sentences you fumbled and the one thing to change tomorrow."],
            ].map(([title, body], index) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-soft text-[14px] font-bold text-blue">
                  {index + 1}
                </span>
                <div>
                  <p className="text-[16px] font-bold text-navy">{title}</p>
                  <p className="text-[15px] leading-6 text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-4 rounded-[24px] border border-line bg-card p-5">
          <h2 className="font-display text-[20px] font-bold text-navy">What it costs</h2>
          <div className="mt-3 flex items-baseline justify-between gap-3 border-b border-line pb-3">
            <div>
              <p className="text-[16px] font-bold text-navy">The try</p>
              <p className="text-[14px] text-muted">Your first {FREE_MINUTES} minutes of calls, and everything else in the app</p>
            </div>
            <p className="text-[18px] font-extrabold text-teal">Free</p>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <div>
              <p className="text-[16px] font-bold text-navy">A plan</p>
              <p className="text-[14px] text-muted">
                {monthly.minutes} minutes every 30 days, a new building each time you finish one
              </p>
            </div>
            <p className="text-right text-[15px] font-semibold text-muted">
              {monthly.price === null ? "Price on the plan screen" : `₹${monthly.price}`}
            </p>
          </div>
          <p className="mt-3 text-[13px] leading-5 text-muted">
            The price is on the plan screen before anything is charged. Nothing renews by itself, and the warm ups, your
            path and your reports stay free whatever you decide.
          </p>
        </section>

        <section className="mt-4 rounded-[24px] border border-line bg-card p-5">
          <h2 className="font-display text-[20px] font-bold text-navy">What this does not do</h2>
          <ul className="mt-3 space-y-2">
            {[
              "No countdown and no crossed-out price. The price is the price.",
              "No invented ratings. You will not see a star score we made up.",
              "No free trial that quietly bills you. Minutes end, and the app says so.",
              "No fake person marking you. It is a model, and the report tells you what it scored and why.",
            ].map((line) => (
              <li key={line} className="flex gap-2 text-[15px] leading-6 text-navy">
                <span aria-hidden className="text-teal">
                  ✓
                </span>
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8 rounded-[24px] bg-navy p-6 text-center">
          <p className="font-display text-[22px] font-extrabold leading-8 text-white">Ten minutes today beats two hours on Sunday.</p>
          <Link
            href="/login?next=/start"
            className="mt-4 flex min-h-14 items-center justify-center rounded-2xl bg-marigold px-5 text-[18px] font-bold text-navy"
          >
            Start free — {FREE_MINUTES} minutes
          </Link>
          <p className="mt-3 text-[13px] text-white/70">Speak English for work, interviews and the meetings you dread.</p>
        </section>
      </div>
    </main>
  );
}
