import { notFound } from "next/navigation";
import { getScene } from "@/lib/scenes";
import { defaultStyleFor } from "@/lib/scenes/grouping";
import type { TutorStyle } from "@/shared/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAcceptedConsent } from "@/shared/consent";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DAY_SECONDS, FREE_TOTAL_SECONDS, secondsForPlan } from "@/lib/plan/limits";
import { CallClient } from "./CallClient";

/**
 * The call screen. A server component only to resolve the scene and the style;
 * everything that touches a microphone, a socket or a clock is in CallClient.
 *
 * The style comes from the scenes page as `?style=kind|strict`, and falls back to
 * the track's default so a bookmarked URL still works.
 */
export default async function CallPage({
  params,
  searchParams,
}: {
  params: Promise<{ sceneId: string }>;
  searchParams: Promise<{ style?: string }>;
}) {
  const { sceneId } = await params;
  const { style } = await searchParams;

  const scene = getScene(sceneId);
  if (!scene) notFound();

  const tutorStyle: TutorStyle =
    style === "kind" || style === "strict" ? style : defaultStyleFor(scene.track);

  // The call page needs to know whether this person has already accepted the audio
  // notice, so the checkbox is not shown again to someone who has.
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("notice_accepted_at").eq("user_id", user.id).maybeSingle()
    : { data: null };

  // The limit states name the allowance (plan 10.5), so the screen is told what it
  // is rather than carrying a second copy of the numbers.
  let planMinutes = Math.round(FREE_TOTAL_SECONDS / 60);
  if (user) {
    const admin = createSupabaseAdminClient();
    const { data: entitlement } = await admin
      .from("entitlements")
      .select("plan, seconds_per_30d")
      .eq("user_id", user.id)
      .order("ends_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const seconds = entitlement?.seconds_per_30d ?? secondsForPlan(entitlement?.plan as string | undefined);
    if (seconds) planMinutes = Math.round(seconds / 60);
  }
  const dayMinutes = Math.round(DAY_SECONDS / 60);

  return (
    <CallClient
      scene={scene}
      tutorStyle={tutorStyle}
      consentAccepted={hasAcceptedConsent(profile?.notice_accepted_at ?? null)}
      dayMinutes={dayMinutes}
      planMinutes={planMinutes}
    />
  );
}
