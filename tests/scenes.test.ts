import { describe, expect, it } from "vitest";
import { getScene, listScenes, scenes } from "@/lib/scenes";
import { SceneSchema } from "@/shared/schemas";

describe("scene files", () => {
  it("has every catalogue scene on disk", () => {
    // 8 from Phase 1, the interview track's twelve, and the office track's thirteen. B4 finishes at 48.
    expect(scenes).toHaveLength(33);
  });

  it("validates every scene against the shared schema", () => {
    for (const scene of scenes) {
      expect(SceneSchema.safeParse(scene).success).toBe(true);
    }
  });

  it("has unique ids", () => {
    const ids = scenes.map((scene) => scene.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every scene exactly 3 goals with 2 starter phrases each", () => {
    for (const scene of scenes) {
      expect(scene.goals).toHaveLength(3);
      expect(scene.goals.map((goal) => goal.id)).toEqual(["g1", "g2", "g3"]);
      for (const goal of scene.goals) {
        expect(goal.starterPhrases).toHaveLength(2);
      }
    }
  });

  it("keeps every call between 3 and 5 minutes", () => {
    for (const scene of scenes) {
      expect(scene.minutes).toBeGreaterThanOrEqual(3);
      expect(scene.minutes).toBeLessThanOrEqual(5);
    }
  });

  it("lists interview scenes first, then office, then service", () => {
    const tracks = listScenes().map((scene) => scene.track);
    const rank = { interview: 0, office: 1, service: 2 } as const;
    const ranks = tracks.map((track) => rank[track]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it("finds a scene by id and throws on an unknown one", () => {
    expect(getScene("office_daily_standup").title).toBe("Daily Standup");
    expect(() => getScene("nope")).toThrow(/Unknown scene id/);
  });
});
