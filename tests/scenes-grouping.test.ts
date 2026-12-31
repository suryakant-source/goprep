import { describe, expect, it } from "vitest";
import { listScenes } from "@/lib/scenes";
import { defaultStyleFor, groupScenes, TRACK_ORDER, TRACK_TITLES } from "@/lib/scenes/grouping";

describe("groupScenes", () => {
  const groups = groupScenes(listScenes());

  it("keeps every scene exactly once", () => {
    const total = groups.reduce((sum, group) => sum + group.scenes.length, 0);
    expect(total).toBe(listScenes().length);
  });

  it("groups interview, office and service in that order", () => {
    expect(groups.map((group) => group.track)).toEqual(["interview", "office", "service"]);
  });

  it("puts the angry-customer role-play under service, not interview", () => {
    const service = groups.find((group) => group.track === "service");
    expect(service?.scenes.map((scene) => scene.id)).toContain("service_angry_customer");
    const interview = groups.find((group) => group.track === "interview");
    expect(interview?.scenes.some((scene) => scene.id === "service_angry_customer")).toBe(false);
  });

  it("never lists the placement call among the catalogue", () => {
    const ids = groups.flatMap((group) => group.scenes.map((scene) => scene.id));
    expect(ids).not.toContain("placement_first_call");
  });

  it("keeps the list order inside a group", () => {
    const interview = groups.find((group) => group.track === "interview");
    const listOrder = listScenes()
      .filter((scene) => scene.track === "interview")
      .map((scene) => scene.id);
    expect(interview?.scenes.map((scene) => scene.id)).toEqual(listOrder);
  });

  it("drops a group with no scenes", () => {
    const onlyOffice = groupScenes(listScenes().filter((scene) => scene.track === "office"));
    expect(onlyOffice.map((group) => group.track)).toEqual(["office"]);
  });

  it("has a title for every track", () => {
    for (const track of TRACK_ORDER) {
      expect(TRACK_TITLES[track].length).toBeGreaterThan(0);
    }
  });
});

describe("defaultStyleFor", () => {
  it("starts interview scenes on Strict", () => {
    expect(defaultStyleFor("interview")).toBe("strict");
  });

  it("starts office and service scenes on Kind", () => {
    expect(defaultStyleFor("office")).toBe("kind");
    expect(defaultStyleFor("service")).toBe("kind");
  });
});
