import type { Scene, Track, TutorStyle } from "@/shared/types";

/** Track headings, in the order the scene list is grouped. */
export const TRACK_ORDER: Track[] = ["interview", "office", "service"];

export const TRACK_TITLES: Record<Track, string> = {
  interview: "Interview",
  office: "Office",
  service: "Customer service",
  // The placement call is offered on its own at the start; it never appears in a
  // group, and it is here only so the record is complete.
  placement: "Placement",
};

export interface SceneGroup {
  track: Track;
  title: string;
  scenes: Scene[];
}

/** Groups scenes by track, keeping the list order inside each group. */
export function groupScenes(scenes: Scene[]): SceneGroup[] {
  return TRACK_ORDER.map((track) => ({
    track,
    title: TRACK_TITLES[track],
    scenes: scenes.filter((scene) => scene.track === track),
  })).filter((group) => group.scenes.length > 0);
}

/**
 * The style a scene starts on (plan section 11): Strict for interview practice,
 * Kind for office situations. The customer-service role-play is a Kind scene -
 * the point is to calm someone down, not to be probed.
 */
export function defaultStyleFor(track: Track): TutorStyle {
  return track === "interview" ? "strict" : "kind";
}
