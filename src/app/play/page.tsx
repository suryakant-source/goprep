import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SpeakGame } from "./SpeakGame";

export const dynamic = "force-dynamic";

/**
 * The free game, for anyone (no account, no microphone).
 *
 * It is the top of the funnel and it is also the honest demo: a topic you did not
 * choose, sixty seconds, no restart. What it cannot do is listen, and the page says
 * so instead of implying otherwise.
 */
export default async function PlayPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/today");

  return (
    <main className="min-h-dvh bg-ground px-4 py-6">
      <div className="mx-auto w-full max-w-[520px]">
        <header className="flex items-center justify-between">
          <Link href="/" className="font-display text-[18px] font-extrabold text-navy">
            Speaking Coach
          </Link>
          <Link href="/login" className="text-[15px] font-semibold text-blue">
            Sign in
          </Link>
        </header>

        <h1 className="mt-6 font-display text-[28px] font-extrabold leading-9 text-navy">
          Sixty seconds on a topic you did not choose
        </h1>
        <p className="mt-2 text-[16px] leading-7 text-muted">
          This is the hard part of speaking practice: not grammar, but not stopping. Do it out loud, on your feet, once a
          day.
        </p>

        <div className="mt-5">
          <SpeakGame />
        </div>

        <p className="mt-4 text-[14px] leading-6 text-muted">
          The room cannot hear you. When you want a coach that can, that is the app: twelve minutes of real calls, free,
          no card.
        </p>
      </div>
    </main>
  );
}
