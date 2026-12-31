import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
 * Saves a finished card set (plan 10.7, 13).
 *
 * The whole set goes to `apply_review` in one call: it moves every card's box, adds
 * the XP once under a key, and marks the day's step. A set that is sent twice cannot
 * move a card twice, because the function checks the key before it does anything.
 */
export async function POST(request: Request, { params }: { params: Promise<{ set: string }> }) {
  const { set } = await params;
  if (set !== "warmup" && set !== "fixes") {
    return NextResponse.json({ message: "Unknown set." }, { status: 404 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as
    | { key?: string; results?: { id: string; correct: boolean }[] }
    | null;
  if (!body?.key || !Array.isArray(body.results)) {
    return NextResponse.json({ message: "Bad request." }, { status: 400 });
  }

  const results = body.results
    .filter((row) => typeof row?.id === "string" && typeof row?.correct === "boolean")
    .map((row) => ({ id: row.id, correct: row.correct }));

  const admin = createSupabaseAdminClient();
  const { error } = await admin.rpc("apply_review", {
    p_user: user.id,
    p_day: istToday(),
    p_step: set,
    p_key: body.key,
    p_results: results,
  });

  if (error) {
    console.error("apply_review failed", error.message);
    return NextResponse.json({ message: "We couldn't save this set." }, { status: 500 });
  }

  return NextResponse.json({ saved: true, count: results.length });
}
