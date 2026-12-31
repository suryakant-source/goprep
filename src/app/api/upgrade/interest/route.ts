import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { OFFER_TERMS } from "@/lib/plan/offer";

/**
 * "Tell me when checkout opens."
 *
 * Checkout is not connected yet, so the offer screen cannot take money and does
 * not pretend to. What it can do honestly is record that this person tried to pay:
 * one row in `events`, which is the same table the pilot's numbers are read from,
 * so the first real signal of willingness to pay is a query and not an opinion.
 *
 * It writes nothing else: no entitlement, no minute, no charge.
 */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { term?: string } | null;
  const term = OFFER_TERMS.find((entry) => entry.id === body?.term)?.id ?? OFFER_TERMS[0].id;

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("events").insert({
    user_id: user.id,
    name: "upgrade_interest",
    props: { term, screen: "upgrade" },
  });

  if (error) {
    console.error("upgrade interest failed", error.message);
    return NextResponse.json({ message: "That didn't save. Try again in a minute." }, { status: 500 });
  }

  return NextResponse.json({ saved: true, term });
}
