import { SceneSchema } from "@/shared/schemas";
import type { Scene } from "@/shared/types";

import hrRound from "@/scenes/interview_hr_round.json";
import projectWalkthrough from "@/scenes/interview_project_walkthrough.json";
import recruiterScreening from "@/scenes/interview_recruiter_screening.json";
import tellMeAboutYourself from "@/scenes/interview_tell_me_about_yourself.json";
import dailyStandup from "@/scenes/office_daily_standup.json";
import explainDelay from "@/scenes/office_explain_delay.json";
import teamIntro from "@/scenes/office_team_intro.json";
import angryCustomer from "@/scenes/service_angry_customer.json";

// Order is the list order: interview first, then office, then service.
const SOURCES: { file: string; raw: unknown }[] = [
  { file: "interview_tell_me_about_yourself", raw: tellMeAboutYourself },
  { file: "interview_hr_round", raw: hrRound },
  { file: "interview_recruiter_screening", raw: recruiterScreening },
  { file: "interview_project_walkthrough", raw: projectWalkthrough },
  { file: "office_daily_standup", raw: dailyStandup },
  { file: "office_explain_delay", raw: explainDelay },
  { file: "office_team_intro", raw: teamIntro },
  { file: "service_angry_customer", raw: angryCustomer },
];

// Validated at module load: a malformed scene file fails here, not mid-call.
export const scenes: Scene[] = SOURCES.map(({ file, raw }) => {
  const result = SceneSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Scene file ${file}.json is invalid: ${result.error.message}`);
  }
  return result.data;
});

export function listScenes(): Scene[] {
  return scenes;
}

export function getScene(id: string): Scene {
  const scene = scenes.find((candidate) => candidate.id === id);
  if (!scene) {
    throw new Error(`Unknown scene id: ${id}`);
  }
  return scene;
}
