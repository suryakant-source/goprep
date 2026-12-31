import {
  CATALOGUE_TRACKS,
  catalogueLessons,
  type CatalogueTrack,
} from "@/lib/scenes/catalogue";

/**
 * Building a season's path (plan 7.2).
 *
 * A catalogue building is the track's sixteen rooms in catalogue order: four floors
 * of three rooms and a corner office. The first room is open, the other fifteen are
 * locked. Nothing here touches the database: the caller inserts these rows.
 *
 * Pure on purpose. The 16-lesson rule, the "one open" rule and the order are the
 * things a test can pin down without a Supabase project.
 */

export type LessonStatus = "locked" | "open" | "done";

export interface PlannedLesson {
  chapter: number;
  position: number;
  sceneId: string;
  difficulty: number;
  status: LessonStatus;
}

export interface PlanInput {
  track: CatalogueTrack;
  difficulty: number;
}

export const LESSONS_PER_BUILDING = 16;
export const FLOORS = 4;
export const ROOMS_PER_FLOOR = 4; // three rooms and a corner office

/** The sixteen lessons of a catalogue building: first one open, the rest locked. */
export function catalogueBuilding({ track, difficulty }: PlanInput): PlannedLesson[] {
  assertDifficulty(difficulty);
  return catalogueLessons(track).map((lesson, index) => ({
    chapter: lesson.chapter,
    position: lesson.position,
    sceneId: lesson.sceneId,
    difficulty,
    status: index === 0 ? "open" : "locked",
  }));
}

function assertDifficulty(difficulty: number): void {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
    throw new Error(`difficulty must be a whole number from 1 to 5, got ${difficulty}`);
  }
}

export interface LessonKey {
  chapter: number;
  position: number;
}

/**
 * Which lesson opens when this one is done (plan 7.2 step 2).
 *
 * The next position on the same floor, or the first room of the next floor. The
 * last room of the last floor opens nothing: the building is finished, and what
 * comes next is a new building, not a lesson.
 */
export function nextLesson(lesson: LessonKey): LessonKey | null {
  if (lesson.position < ROOMS_PER_FLOOR) {
    return { chapter: lesson.chapter, position: lesson.position + 1 };
  }
  if (lesson.chapter < FLOORS) {
    return { chapter: lesson.chapter + 1, position: 1 };
  }
  return null;
}

/** Whether every room on a floor is done. */
export function isFloorDone(lessons: { chapter: number; status: LessonStatus }[], chapter: number): boolean {
  const onFloor = lessons.filter((lesson) => lesson.chapter === chapter);
  return onFloor.length === ROOMS_PER_FLOOR && onFloor.every((lesson) => lesson.status === "done");
}

/** Whether the whole building is done. */
export function isBuildingDone(lessons: { status: LessonStatus }[]): boolean {
  return lessons.length === LESSONS_PER_BUILDING && lessons.every((lesson) => lesson.status === "done");
}

export type NextBuildingKind = "deeper" | "new-area";

export interface NextBuilding {
  kind: NextBuildingKind;
  track: CatalogueTrack;
  label: string;
}

/**
 * The two choices at the end of a building (plan 7.1): go deeper on the same track,
 * or try a track whose catalogue they have not finished. A track already finished
 * is not offered again as a catalogue; "deeper" is the way back to it.
 */
export function nextBuildings(
  finishedTrack: CatalogueTrack,
  finishedTracks: CatalogueTrack[],
): NextBuilding[] {
  const choices: NextBuilding[] = [
    { kind: "deeper", track: finishedTrack, label: "Go deeper" },
  ];
  for (const track of CATALOGUE_TRACKS) {
    if (finishedTracks.includes(track)) continue;
    choices.push({ kind: "new-area", track, label: "Try a new area" });
  }
  return choices;
}

/** The lesson a person should open today: the only one marked open. */
export function openLesson<T extends { status: LessonStatus }>(lessons: T[]): T | undefined {
  return lessons.find((lesson) => lesson.status === "open");
}
