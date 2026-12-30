import { describe, expect, it } from "vitest";
import { catalogueBuilding } from "@/lib/path/build";
import {
  afterRoomDone,
  floorIsDue,
  nextFloorToGenerate,
  pathView,
  type PathLesson,
} from "@/lib/path/state";

function building(): PathLesson[] {
  return catalogueBuilding({ track: "interview", difficulty: 2 }).map((lesson) => ({
    chapter: lesson.chapter,
    position: lesson.position,
    sceneId: lesson.sceneId,
    status: lesson.status,
  }));
}

/**
 * A generated season: floor 1 is there, floors 2 to 4 are generated later (7.2
 * steps 3 and 4). A catalogue season has all sixteen at once, which is the other
 * fixture below.
 */
function generatedStart(): PathLesson[] {
  return building().filter((lesson) => lesson.chapter === 1);
}

/** Mark a room done the way a finished call would. */
function done(lessons: PathLesson[], chapter: number, position: number): PathLesson[] {
  return afterRoomDone(lessons, { chapter, position });
}

function floorOf(lessons: PathLesson[], chapter: number): PathLesson[] {
  return lessons
    .filter((lesson) => lesson.chapter === chapter)
    .sort((a, b) => a.position - b.position);
}

describe("floorIsDue (7.2 step 4)", () => {
  it("is false before position 3 of the floor before is done", () => {
    const lessons = generatedStart();
    expect(floorIsDue(lessons, 2)).toBe(false);
  });

  it("is true once position 3 of the floor before is done, a room before the corner office", () => {
    let lessons = generatedStart();
    lessons = done(lessons, 1, 1);
    lessons = done(lessons, 1, 2);
    expect(floorIsDue(lessons, 2)).toBe(false);
    lessons = done(lessons, 1, 3);
    expect(floorIsDue(lessons, 2)).toBe(true);
  });

  it("has nothing to say about the first floor", () => {
    expect(floorIsDue(generatedStart(), 1)).toBe(false);
    expect(floorIsDue(generatedStart(), 5)).toBe(false);
  });
});

describe("nextFloorToGenerate", () => {
  it("is null on a fresh building", () => {
    expect(nextFloorToGenerate(generatedStart())).toBeNull();
  });

  it("is the next floor once position 3 of the one before is done", () => {
    let lessons = generatedStart();
    lessons = done(lessons, 1, 3);
    expect(nextFloorToGenerate(lessons)).toBe(2);
  });

  it("does not ask again for a floor that is already there", () => {
    let lessons = generatedStart();
    lessons = done(lessons, 1, 3);
    lessons = [...lessons, ...insertFloor(2, "locked")];
    expect(nextFloorToGenerate(lessons)).toBeNull();
  });

  it("moves on to the next floor in order", () => {
    let lessons = generatedStart();
    lessons = done(lessons, 1, 3);
    lessons = [...lessons, ...insertFloor(2, "locked")];
    lessons = done(lessons, 2, 3);
    expect(nextFloorToGenerate(lessons)).toBe(3);
  });
});

function insertFloor(chapter: number, firstStatus: "open" | "locked"): PathLesson[] {
  return Array.from({ length: 4 }, (_, index) => ({
    chapter,
    position: index + 1,
    sceneId: `gen_floor${chapter}_${index + 1}`,
    status: index === 0 ? firstStatus : ("locked" as const),
  }));
}

describe("pathView", () => {
  it("shows four floors, the first open and the rest not started", () => {
    const view = pathView(generatedStart());
    expect(view.floors).toHaveLength(4);
    expect(view.floors[0].state).toBe("open");
    expect(view.floors[1].state).toBe("not-started");
    expect(view.floors[3].state).toBe("not-started");
    expect(view.finished).toBe(false);
  });

  it("points at the room to start today", () => {
    const view = pathView(building());
    expect(view.next).toEqual({ chapter: 1, position: 1, sceneId: "interview_recruiter_screening" });
  });

  it("marks the fourth room of each floor as the corner office", () => {
    const view = pathView(building());
    expect(view.floors[0].rooms).toHaveLength(4);
    expect(view.floors[0].rooms[3].isFinale).toBe(true);
    expect(view.floors[0].rooms[2].isFinale).toBe(false);
  });

  it("shows a floor with no rooms as being built once its turn comes", () => {
    let lessons = generatedStart();
    lessons = done(lessons, 1, 3);
    expect(pathView(lessons).floors[1].state).toBe("being-built");
    expect(pathView(lessons).floors[1].rooms).toEqual([]);
  });

  it("counts the rooms done on a floor", () => {
    let lessons = building();
    lessons = done(lessons, 1, 1);
    lessons = done(lessons, 1, 2);
    expect(pathView(lessons).floors[0].done).toBe(2);
    expect(pathView(lessons).floors[0].state).toBe("open");
  });

  it("calls a floor done when all four rooms are", () => {
    let lessons = building();
    for (const position of [1, 2, 3, 4]) lessons = done(lessons, 1, position);
    expect(pathView(lessons).floors[0].state).toBe("done");
  });

  it("shows the whole building finished and no next room", () => {
    let lessons = building();
    for (let chapter = 1; chapter <= 4; chapter += 1) {
      for (const position of [1, 2, 3, 4]) lessons = done(lessons, chapter, position);
    }
    const view = pathView(lessons);
    expect(view.finished).toBe(true);
    expect(view.next).toBeNull();
    expect(view.floors.every((floor) => floor.state === "done")).toBe(true);
  });

  it("keeps a catalogue building's later rooms locked until they are reached", () => {
    let lessons = building();
    lessons = [...lessons, ...insertFloor(2, "locked")];
    expect(pathView(lessons).floors[1].state).toBe("locked");
  });
});

describe("afterRoomDone", () => {
  it("marks the room done and opens the next one", () => {
    const lessons = afterRoomDone(building(), { chapter: 1, position: 1 });
    expect(floorOf(lessons, 1).map((room) => room.status)).toEqual(["done", "open", "locked", "locked"]);
  });

  it("opens the first room of the next floor after the corner office", () => {
    let lessons = building();
    for (const position of [1, 2, 3, 4]) lessons = done(lessons, 1, position);
    expect(floorOf(lessons, 2).map((room) => room.status)).toEqual(["open", "locked", "locked", "locked"]);
  });

  it("leaves nothing open after the last room of the last floor", () => {
    let lessons = building();
    for (let chapter = 1; chapter <= 3; chapter += 1) {
      for (const position of [1, 2, 3, 4]) lessons = done(lessons, chapter, position);
    }
    for (const position of [1, 2, 3]) lessons = done(lessons, 4, position);
    const finished = afterRoomDone(lessons, { chapter: 4, position: 4 });
    expect(finished.some((lesson) => lesson.status === "open")).toBe(false);
    expect(finished.every((lesson) => lesson.status === "done")).toBe(true);
  });

  it("is safe to run twice", () => {
    const once = afterRoomDone(building(), { chapter: 1, position: 1 });
    const twice = afterRoomDone(once, { chapter: 1, position: 1 });
    expect(twice).toEqual(once);
  });

  it("does not touch the lessons it was given", () => {
    const lessons = building();
    const before = JSON.stringify(lessons);
    afterRoomDone(lessons, { chapter: 1, position: 1 });
    expect(JSON.stringify(lessons)).toBe(before);
  });
});
