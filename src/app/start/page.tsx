import { redirect } from "next/navigation";
import { Onboarding } from "@/app/start/Onboarding";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Onboarding (plan 10.2). A person who has finished it goes to Today; a person who
 * has not starts where they left off, because every step saves.
 */
export default async function StartPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/start");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, track, target_role, experience, comfort, daily_target, reminder_hour, onboarded_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile?.onboarded_at) redirect("/today");

  return (
    <Onboarding
      initial={{
        displayName: profile?.display_name ?? undefined,
        track: (profile?.track as "interview" | "office" | "service" | null) ?? undefined,
        targetRole: profile?.target_role ?? undefined,
        experience: (profile?.experience as "student" | "fresher" | "1_3" | "4_plus" | null) ?? undefined,
        comfort: (profile?.comfort as 1 | 2 | 3 | 4 | null) ?? undefined,
        dailyTarget: (profile?.daily_target as "light" | "full" | null) ?? undefined,
        reminderHour: (profile?.reminder_hour as number | null) ?? undefined,
      }}
    />
  );
}
