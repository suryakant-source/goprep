import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Deletes the person's calls and reports, and the cards made from them.
 *
 * What stays is what the sheet promises: the path, the streak and the minutes
 * already used. The ledger is never touched, so deleting history cannot give
 * minutes back.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const admin = createSupabaseAdminClient();
  const steps = [
    admin.from("reports").delete().eq("user_id", user.id),
    admin.from("call_scores").delete().eq("user_id", user.id),
    admin.from("review_cards").delete().eq("user_id", user.id),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) {
      console.error("delete failed", error.message);
      return NextResponse.json({ message: "That didn't work." }, { status: 500 });
    }
  }

  const { error } = await admin.from("calls").delete().eq("user_id", user.id);
  if (error) {
    console.error("calls delete failed", error.message);
    return NextResponse.json({ message: "That didn't work." }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
