import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CardSet } from "./CardSet";
import { warmupSet, type DueCard, type WarmupCard } from "@/lib/cards/build";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Every day in this product is the date in India (plan 5.3). */
function istToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Warm up and Fix it (plan 10.7; screens PDF pages 45 to 61).
 *
 * The set is decided here, from the person's own cards, and the screen only draws
 * it: `warmupSet` picks the due cards oldest first and never more than five, and
 * Fix it takes the fixes today's call left behind. Nothing is invented on the
 * client, and an empty set is a state with a way out, not an error.
 */
export default async function PractisePage({ params }: { params: Promise<{ set: string }> }) {
  const { set } = await params;
  if (set !== "warmup" && set !== "fixes") notFound();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/practise/${set}`);

  const admin = createSupabaseAdminClient();
  const today = istToday();

  let dueQuery = admin
    .from("review_cards")
    .select("id, kind, prompt, answer, why, box, due_on")
    .eq("user_id", user.id)
    .lt("box", 6)
    .order("due_on", { ascending: true, nullsFirst: true })
    .limit(5);

  dueQuery =
    set === "fixes"
      ? dueQuery.eq("kind", "fix").gte("created_at", `${today}T00:00:00+05:30`)
      : dueQuery.or(`due_on.is.null,due_on.lte.${today}`);

  const { data: rows } = await dueQuery;

  const due: DueCard[] = (rows ?? []).map((row) => ({
    id: row.id as string,
    kind: row.kind as DueCard["kind"],
    prompt: row.prompt as string,
    answer: row.answer as string,
    why: (row.why as string) ?? "",
    box: row.box as number,
    dueOn: (row.due_on as string | null) ?? null,
  }));

  const cards: WarmupCard[] = set === "warmup" ? warmupSet(due, []) : due;

  if (cards.length === 0) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-ground px-6 text-center">
        <h1 className="font-display text-[26px] font-extrabold text-navy">No cards yet</h1>
        <p className="mt-3 max-w-[320px] text-[17px] leading-6 text-muted">
          Make your first call and I will build cards from what you say.
        </p>
        <Link
          href="/scenes"
          className="mt-8 flex min-h-14 w-full max-w-[320px] items-center justify-center rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)]"
        >
          Make a call
        </Link>
        <Link href="/today" className="mt-4 text-[15px] font-medium text-muted underline">
          Back
        </Link>
      </main>
    );
  }

  const { data: streak } = await admin
    .from("streaks")
    .select("current")
    .eq("user_id", user.id)
    .maybeSingle();

  return <CardSet set={set} cards={cards} streak={(streak?.current as number) ?? 0} />;
}
