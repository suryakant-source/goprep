import { FLOORS, LESSONS_PER_BUILDING, ROOMS_PER_FLOOR, isFloorDone, nextLesson, type LessonStatus } from "./build";

/**
 * The path as a person sees it (plan 7.2 and 10.4).
 *
 * A building is four floors. A floor that has been generated has its four rooms;
 * a floor that has not is either "being built" (its turn has come and the model is
 * working) or simply not started. The rules that decide which of those it is live
 * here rather than in the Path view, so the view only draws what it is given.
 *
 * Pure: the caller reads the lessons from the database and passes them in.
 */

export interface PathLesson {
  chapter: number;
  position: number;
  sceneId: string;
  status: LessonStatus;
  bestStars?: number;
  bestScore?: number | null;
}

export type FloorState = "done" | "open" | "locked" | "being-built" | "not-started";

export interface PathRoom {
  position: number;
  sceneId: string | null;
  status: LessonStatus | "missing";
  isFinale: boolean;
  bestStars: number;
}

export interface PathFloor {
  chapter: number;
  state: FloorState;
  rooms: PathRoom[];
  /** Rooms finished on this floor, 0 to 4. */
  done: number;
}

export interface PathView {
  floors: PathFloor[];
  /** The room to start today, if there is one. */
  next: { chapter: number; position: number; sceneId: string } | null;
  /** True when the whole building is finished and the next one has not started. */
  finished: boolean;
}

function roomsOf(lessons: PathLesson[], chapter: number): PathLesson[] {
  return lessons
    .filter((lesson) => lesson.chapter === chapter)
    .sort((a, b) => a.position - b.position);
}

/**
 * Whether the next floor's turn has come (7.2 step 4): "floors 2 to 4 are generated
 * when the person finishes position 3 of the floor before". Position 3, not 4, so the
 * floor is ready about a day ahead of the corner office.
 */
export function floorIsDue(lessons: PathLesson[], chapter: number): boolean {
  if (chapter <= 1 || chapter > FLOORS) return false;
  const before = roomsOf(lessons, chapter - 1);
  const third = before.find((lesson) => lesson.position === 3);
  return third?.status === "done";
}

/**
 * The floor that should be generated now, if any: the first floor with no lessons
 * whose predecessor has reached position 3. Returns null when everything due is
 * already there.
 */
export function nextFloorToGenerate(lessons: PathLesson[]): number | null {
  for (let chapter = 2; chapter <= FLOORS; chapter += 1) {
    if (roomsOf(lessons, chapter).length > 0) continue;
    if (floorIsDue(lessons, chapter)) return chapter;
    return null;
  }
  return null;
}

/** The status of a generated floor: done, open, or locked behind the floor before. */
function floorState(lessons: PathLesson[], chapter: number): FloorState {
  const rooms = roomsOf(lessons, chapter);
  if (rooms.length === 0) {
    if (chapter === 1) return "not-started";
    if (floorIsDue(lessons, chapter)) return "being-built";
    return isFloorDone(lessons, chapter - 1) ? "being-built" : "not-started";
  }
  if (isFloorDone(lessons, chapter)) return "done";
  if (rooms.some((room) => room.status === "open" || room.status === "done")) return "open";
  return "locked";
}

/**
 * The whole path for the Path screen: four floors in order, each with its four
 * rooms or with the reason it has none yet, plus the room to start today.
 */
export function pathView(lessons: PathLesson[]): PathView {
  const floors: PathFloor[] = [];
  for (let chapter = 1; chapter <= FLOORS; chapter += 1) {
    const rooms = roomsOf(lessons, chapter);
    floors.push({
      chapter,
      state: floorState(lessons, chapter),
      done: rooms.filter((room) => room.status === "done").length,
      rooms:
        rooms.length === 0
          ? []
          : Array.from({ length: ROOMS_PER_FLOOR }, (_, index) => {
              const position = index + 1;
              const room = rooms.find((lesson) => lesson.position === position);
              return {
                position,
                sceneId: room?.sceneId ?? null,
                status: room ? room.status : ("missing" as const),
                isFinale: position === ROOMS_PER_FLOOR,
                bestStars: room?.bestStars ?? 0,
              };
            }),
    });
  }

  const open = lessons.find((lesson) => lesson.status === "open");
  const finished = lessons.length === LESSONS_PER_BUILDING && lessons.every((lesson) => lesson.status === "done");

  return {
    floors,
    next: open ? { chapter: open.chapter, position: open.position, sceneId: open.sceneId } : null,
    finished,
  };
}

/**
 * What finishing a room does to the path: the room becomes done and the next one
 * opens. The next room is the next position on the floor, then the first room of
 * the next floor; after the corner office of floor 4 there is no next room, and
 * the building is finished.
 *
 * A room that is already open stays open, so this is safe to call twice.
 */
export function afterRoomDone(lessons: PathLesson[], done: { chapter: number; position: number }): PathLesson[] {
  const next = nextLesson(done);
  return lessons.map((lesson) => {
    if (lesson.chapter === done.chapter && lesson.position === done.position) {
      return { ...lesson, status: "done" as LessonStatus };
    }
    if (
      next &&
      lesson.chapter === next.chapter &&
      lesson.position === next.position &&
      lesson.status === "locked"
    ) {
      return { ...lesson, status: "open" as LessonStatus };
    }
    return lesson;
  });
}
