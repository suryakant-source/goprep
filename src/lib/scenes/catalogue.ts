import type { Track } from "@/shared/types";

/**
 * The catalogue's order (plan section 8): four floors of four rooms, the fourth
 * room of each floor being the corner office.
 *
 * This is the only place that knows a room's position on the path. The scene files
 * carry the words; this carries where they sit, so B5 can build a building from
 * the catalogue without a scene file knowing anything about a path.
 *
 * "Placement" is deliberately absent: the placement call is not in the catalogue.
 */

export type CatalogueTrack = Exclude<Track, "placement">;

export interface CatalogueLesson {
  chapter: number;      // 1 to 4, the floor
  position: number;     // 1 to 3 rooms, 4 the corner office
  sceneId: string;
}

const ORDER: Record<CatalogueTrack, string[]> = {
  interview: [
    "interview_recruiter_screening",
    "interview_tell_me_about_yourself",
    "interview_why_this_job",
    "interview_first_round",
    "interview_project_walkthrough",
    "interview_mistake_i_fixed",
    "interview_working_in_a_team",
    "interview_lead_round",
    "interview_strength_weakness",
    "interview_gap_or_low_marks",
    "interview_thinking_aloud",
    "interview_hr_round",
    "interview_questions_for_them",
    "interview_salary_talk",
    "interview_joining_date",
    "interview_final_director",
  ],
  office: [
    "office_team_intro",
    "office_daily_standup",
    "office_ask_for_help",
    "office_first_one_to_one",
    "office_explain_delay",
    "office_say_no",
    "office_report_mistake",
    "office_client_status",
    "office_disagree",
    "office_pitch_idea",
    "office_give_feedback",
    "office_present_leadership",
    "office_negotiate_deadline",
    "office_ask_for_raise",
    "office_handover",
    "office_appraisal",
  ],
  service: [
    "service_first_hello",
    "service_take_complaint",
    "service_explain_policy",
    "service_busy_morning",
    "service_angry_customer",
    "service_late_delivery",
    "service_wrong_bill",
    "service_double_trouble",
    "service_step_by_step",
    "service_offer_alternative",
    "service_follow_up",
    "service_returning_caller",
    "service_honest_upsell",
    "service_outage",
    "service_transfer",
    "service_vip_complaint",
  ],
};

export const CATALOGUE_TRACKS: CatalogueTrack[] = ["interview", "office", "service"];

/** The track's sixteen rooms, in path order, with their floor and position. */
export function catalogueLessons(track: CatalogueTrack): CatalogueLesson[] {
  return ORDER[track].map((sceneId, index) => ({
    chapter: Math.floor(index / 4) + 1,
    position: (index % 4) + 1,
    sceneId,
  }));
}

/** The corner office of one floor. */
export function finaleOf(track: CatalogueTrack, chapter: number): string {
  const found = catalogueLessons(track).find(
    (lesson) => lesson.chapter === chapter && lesson.position === 4,
  );
  if (!found) throw new Error(`No floor ${chapter} in ${track}`);
  return found.sceneId;
}

/** The goal line shown at the top of the path, per track (plan section 8). */
export const TRACK_GOAL: Record<CatalogueTrack, string> = {
  interview: "Walk into an interview and walk out with an offer",
  office: "Speak up at work and be understood the first time",
  service: "Handle any customer without losing your calm",
};
