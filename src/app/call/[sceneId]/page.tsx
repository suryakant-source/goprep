import { notFound } from "next/navigation";
import { getScene } from "@/lib/scenes";
import { defaultStyleFor } from "@/lib/scenes/grouping";
import type { TutorStyle } from "@/shared/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAcceptedConsent } from "@/shared/consent";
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

  return (
    <CallClient
      scene={scene}
      tutorStyle={tutorStyle}
      consentAccepted={hasAcceptedConsent(profile?.notice_accepted_at ?? null)}
    />
  );
}
