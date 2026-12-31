import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves the reminder: an hour 7 to 21, or none, and how it arrives (plan 10.12). */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { hour?: number | null; channel?: string } | null;
  const hour = body?.hour ?? null;
  const channel = body?.channel ?? "none";

  if (hour !== null && (!Number.isInteger(hour) || hour < 7 || hour > 21)) {
    return NextResponse.json({ message: "Pick an hour between 7 and 21." }, { status: 400 });
  }
  if (!["none", "push", "email"].includes(channel)) {
    return NextResponse.json({ message: "Unknown channel." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .update({ reminder_hour: hour, reminder_channel: hour === null ? "none" : channel })
    .eq("user_id", user.id);

  if (error) {
    console.error("reminder save failed", error.message);
    return NextResponse.json({ message: "That didn't save." }, { status: 500 });
  }
  return NextResponse.json({ saved: true });
}
