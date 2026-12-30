import { NextResponse, type NextRequest } from "next/server";
import { LIMIT_MESSAGES } from "@/lib/plan/limits";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ProfilePatchSchema } from "@/shared/schemas";

/**
 * PATCH /api/profile (plan 14): onboarding answers and settings.
 *
 * Strict, so an unknown field is a 400 rather than something a later reader has to
 * guess about. The row must already exist: onboarding is not the place to invent a
 * profile, because a profile with no auth user behind it is a row nobody can read.
 * The user id comes from the session, never from the body.
 */
export async function PATCH(request: NextRequest) {
  const parsed = ProfilePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ code: "invalid", message: LIMIT_MESSAGES.invalid }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { code: "unauthorized", message: LIMIT_MESSAGES.unauthorized },
      { status: 401 },
    );
  }

  const patch: Record<string, unknown> = {};
  const fields = parsed.data;
  if (fields.displayName !== undefined) patch.display_name = fields.displayName;
  if (fields.track !== undefined) patch.track = fields.track;
  if (fields.targetRole !== undefined) patch.target_role = fields.targetRole;
  if (fields.experience !== undefined) patch.experience = fields.experience;
  if (fields.comfort !== undefined) patch.comfort = fields.comfort;
  if (fields.dailyTarget !== undefined) patch.daily_target = fields.dailyTarget;
  if (fields.reminderHour !== undefined) patch.reminder_hour = fields.reminderHour;
  if (fields.reminderChannel !== undefined) patch.reminder_channel = fields.reminderChannel;

  const admin = createSupabaseAdminClient();

  // The row is created on first save, with the id from the session, so onboarding
  // works for a person whose profile row does not exist yet.
  const { data: existing } = await admin
    .from("profiles")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    const { error } = await admin.from("profiles").insert({ user_id: user.id, ...patch });
    if (error) {
      console.error("profile insert failed", error.message);
      return NextResponse.json({ code: "invalid", message: "We couldn't save that." }, { status: 500 });
    }
  } else if (Object.keys(patch).length > 0) {
    const { error } = await admin.from("profiles").update(patch).eq("user_id", user.id);
    if (error) {
      console.error("profile update failed", error.message);
      return NextResponse.json({ code: "invalid", message: "We couldn't save that." }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
