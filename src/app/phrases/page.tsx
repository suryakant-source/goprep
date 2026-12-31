import { redirect } from "next/navigation";
import { PhrasesList } from "./PhrasesList";
import { phraseCounts, type PhraseCard } from "@/lib/cards/phrases";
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
 * Phrases (plan 10.9; screens PDF pages 92 to 94).
 *
 * Every card a person has made: a fix is a thing to fix, a phrase is a thing to
 * keep. The list, the search and the chips are drawn from the person's own cards,
 * and the due line comes from the card's box, so the screen never guesses when a
 * card comes back.
 */
export default async function PhrasesPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/phrases");

  const admin = createSupabaseAdminClient();
  const [cardsRes, streakRes, xpRes, entRes, usageRes] = await Promise.all([
    admin
      .from("review_cards")
      .select("id, kind, prompt, answer, why, box, due_on, source_call_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    admin.from("streaks").select("current").eq("user_id", user.id).maybeSingle(),
    admin.from("xp_events").select("xp").eq("user_id", user.id),
    admin.from("entitlements").select("ends_at, seconds_per_30d").eq("user_id", user.id).order("ends_at", { ascending: false }).limit(1),
    admin.from("usage_ledger").select("reserved_sec, billed_sec").eq("user_id", user.id),
  ]);

  const cards: PhraseCard[] = (cardsRes.data ?? []).map((row) => ({
    id: row.id as string,
    kind: row.kind as PhraseCard["kind"],
    prompt: row.prompt as string,
    answer: row.answer as string,
    box: row.box as number,
    dueOn: (row.due_on as string | null) ?? null,
  }));

  const xp = (xpRes.data ?? []).reduce((sum, row) => sum + (row.xp ?? 0), 0);
  const entitlement = (entRes.data ?? [])[0] ?? null;
  const used = (usageRes.data ?? []).reduce((sum, row) => sum + (row.billed_sec ?? row.reserved_sec ?? 0), 0);
  const minutes = entitlement ? Math.max(0, Math.round((entitlement.seconds_per_30d - used) / 60)) : null;

  return (
    <PhrasesList
      cards={cards}
      counts={phraseCounts(cards)}
      today={istToday()}
      streak={streakRes.data?.current ?? 0}
      xp={xp}
      minutes={minutes}
      why={Object.fromEntries((cardsRes.data ?? []).map((row) => [row.id as string, (row.why as string) ?? ""]))}
    />
  );
}
