import { notFound } from "next/navigation";
import { getScene } from "@/lib/scenes";
import { defaultStyleFor } from "@/lib/scenes/grouping";
import type { TutorStyle } from "@/shared/types";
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

  return <CallClient scene={scene} tutorStyle={tutorStyle} />;
}
