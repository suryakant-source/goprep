import { redirect } from "next/navigation";
import { SettingsClient } from "./SettingsClient";
import { settingsRows, type DailyTarget, type ReminderChannel } from "@/lib/settings/view";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Settings (plan 10.12; screens PDF pages 100 to 103).
 *
 * Five rows that say what the product currently believes about the person, the
 * reminder editor, and the two deletions. Every row reads the same profile the
 * rest of the app reads, so nothing here can drift from what Today shows.
 */
export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/settings");

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("display_name, target_role, daily_target, reminder_hour, reminder_channel, notice_accepted_at")
    .eq("user_id", user.id)
    .maybeSingle();

  const rows = settingsRows({
    displayName: (profile?.display_name as string) ?? null,
    targetRole: (profile?.target_role as string) ?? null,
    dailyTarget: ((profile?.daily_target as DailyTarget) ?? "full"),
    reminderHour: (profile?.reminder_hour as number | null) ?? null,
    reminderChannel: ((profile?.reminder_channel as ReminderChannel) ?? "none"),
  }).map((row) =>
    row.key === "voice" && profile?.notice_accepted_at
      ? { ...row, value: `Agreed ${new Date(profile.notice_accepted_at as string).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` }
      : row,
  );

  return (
    <SettingsClient
      rows={rows}
      reminderHour={(profile?.reminder_hour as number | null) ?? null}
      reminderChannel={((profile?.reminder_channel as ReminderChannel) ?? "none")}
      email={user.email ?? ""}
    />
  );
}
