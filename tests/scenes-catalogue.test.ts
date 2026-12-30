import { describe, expect, it } from "vitest";
import { getScene, scenes } from "@/lib/scenes";
import { CATALOGUE_TRACKS, catalogueLessons, finaleOf, TRACK_GOAL } from "@/lib/scenes/catalogue";

describe("the catalogue", () => {
  it("has sixteen rooms in every track, four floors of four", () => {
    for (const track of CATALOGUE_TRACKS) {
      const lessons = catalogueLessons(track);
      expect(lessons).toHaveLength(16);
      expect(lessons.filter((lesson) => lesson.position === 4)).toHaveLength(4);
      for (const chapter of [1, 2, 3, 4]) {
        expect(lessons.filter((lesson) => lesson.chapter === chapter)).toHaveLength(4);
      }
    }
  });

  it("names a scene that exists, once, in every position", () => {
    for (const track of CATALOGUE_TRACKS) {
      const ids = catalogueLessons(track).map((lesson) => lesson.sceneId);
      expect(new Set(ids).size).toBe(16);
      for (const id of ids) {
        expect(getScene(id).track).toBe(track);
      }
    }
  });

  it("has a corner office on every floor, and it is the fourth room", () => {
    for (const track of CATALOGUE_TRACKS) {
      for (const chapter of [1, 2, 3, 4]) {
        const finale = finaleOf(track, chapter);
        const lesson = catalogueLessons(track).find((entry) => entry.sceneId === finale);
        expect(lesson).toMatchObject({ chapter, position: 4 });
        expect(getScene(finale).minutes).toBe(5);
      }
    }
  });

  it("leaves the placement call out of the catalogue", () => {
    expect(scenes.map((scene) => scene.id)).not.toContain("placement_first_call");
    expect(getScene("placement_first_call").track).toBe("placement");
  });

  it("gives every track its goal line", () => {
    expect(TRACK_GOAL.interview).toContain("interview");
    expect(TRACK_GOAL.office).toContain("work");
    expect(TRACK_GOAL.service).toContain("customer");
  });
});
