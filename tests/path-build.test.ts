import { describe, expect, it } from "vitest";
import {
  LESSONS_PER_BUILDING,
  catalogueBuilding,
  isBuildingDone,
  isFloorDone,
  nextBuildings,
  nextLesson,
  openLesson,
} from "@/lib/path/build";

describe("catalogueBuilding", () => {
  it("gives sixteen lessons with exactly one open", () => {
    const lessons = catalogueBuilding({ track: "interview", difficulty: 2 });
    expect(lessons).toHaveLength(LESSONS_PER_BUILDING);
    expect(lessons.filter((lesson) => lesson.status === "open")).toHaveLength(1);
    expect(lessons[0]).toMatchObject({ chapter: 1, position: 1, status: "open", difficulty: 2 });
    expect(lessons.filter((lesson) => lesson.status === "locked")).toHaveLength(15);
  });

  it("keeps the catalogue order: four floors of four, corner office last on each", () => {
    const lessons = catalogueBuilding({ track: "service", difficulty: 1 });
    expect(lessons.map((lesson) => `${lesson.chapter}.${lesson.position}`)).toEqual([
      "1.1", "1.2", "1.3", "1.4",
      "2.1", "2.2", "2.3", "2.4",
      "3.1", "3.2", "3.3", "3.4",
      "4.1", "4.2", "4.3", "4.4",
    ]);
    expect(new Set(lessons.map((lesson) => lesson.sceneId)).size).toBe(16);
  });

  it("refuses a difficulty outside 1 to 5", () => {
    expect(() => catalogueBuilding({ track: "office", difficulty: 0 })).toThrow(/difficulty/);
    expect(() => catalogueBuilding({ track: "office", difficulty: 6 })).toThrow(/difficulty/);
  });
});

describe("nextLesson", () => {
  it("walks a floor, then the next floor, then stops", () => {
    expect(nextLesson({ chapter: 1, position: 1 })).toEqual({ chapter: 1, position: 2 });
    expect(nextLesson({ chapter: 1, position: 3 })).toEqual({ chapter: 1, position: 4 });
    expect(nextLesson({ chapter: 1, position: 4 })).toEqual({ chapter: 2, position: 1 });
    expect(nextLesson({ chapter: 4, position: 4 })).toBeNull();
  });
});

describe("floor and building state", () => {
  it("a floor is done only when all four rooms are", () => {
    const lessons = catalogueBuilding({ track: "interview", difficulty: 3 }).map((lesson) =>
      lesson.chapter === 1 ? { ...lesson, status: "done" as const } : lesson,
    );
    expect(isFloorDone(lessons, 1)).toBe(true);
    expect(isFloorDone(lessons, 2)).toBe(false);
    expect(isBuildingDone(lessons)).toBe(false);
  });

  it("a building is done when all sixteen are", () => {
    const lessons = catalogueBuilding({ track: "interview", difficulty: 3 }).map((lesson) => ({
      ...lesson,
      status: "done" as const,
    }));
    expect(isBuildingDone(lessons)).toBe(true);
  });

  it("finds the one open lesson", () => {
    const lessons = catalogueBuilding({ track: "office", difficulty: 2 });
    expect(openLesson(lessons)?.sceneId).toBe("office_team_intro");
  });
});

describe("nextBuildings", () => {
  it("offers deeper, and the catalogues not yet finished", () => {
    const choices = nextBuildings("interview", ["interview"]);
    expect(choices[0]).toMatchObject({ kind: "deeper", track: "interview" });
    expect(choices.filter((choice) => choice.kind === "new-area").map((choice) => choice.track)).toEqual([
      "office",
      "service",
    ]);
  });

  it("does not offer a finished catalogue again", () => {
    const choices = nextBuildings("office", ["interview", "office", "service"]);
    expect(choices).toHaveLength(1);
    expect(choices[0].kind).toBe("deeper");
  });
});
