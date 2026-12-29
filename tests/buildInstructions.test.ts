import { describe, expect, it } from "vitest";
import { buildInstructions, WRAP_UP_SUFFIX } from "@/lib/prompt/buildInstructions";
import { getScene, listScenes } from "@/lib/scenes";

const scene = getScene("office_daily_standup");

describe("buildInstructions", () => {
  it("opens with the persona and the scenario", () => {
    const text = buildInstructions(scene, "kind");
    expect(text.startsWith(`You are ${scene.persona.name}, ${scene.persona.role}.`)).toBe(true);
    expect(text).toContain(scene.scenario);
  });

  it("includes the opening line the AI must say first", () => {
    expect(buildInstructions(scene, "kind")).toContain(`Start the call by saying exactly: "${scene.openingLine}"`);
  });

  it("lists all three goals in order, numbered", () => {
    const text = buildInstructions(scene, "strict");
    scene.goals.forEach((goal, index) => {
      expect(text).toContain(`${index + 1}. ${goal.text}`);
    });
  });

  it("uses the kind style block and not the strict one", () => {
    const text = buildInstructions(scene, "kind");
    expect(text).toContain("Be warm and encouraging.");
    expect(text).not.toContain("Do not praise.");
  });

  it("uses the strict style block and not the kind one", () => {
    const text = buildInstructions(scene, "strict");
    expect(text).toContain("Be professional and a little demanding");
    expect(text).not.toContain("Be warm and encouraging.");
  });

  it("leaves no unfilled placeholder", () => {
    for (const style of ["kind", "strict"] as const) {
      expect(buildInstructions(scene, style)).not.toContain("{");
    }
  });

  it("fills the persona name into the rules as well as the first line", () => {
    const text = buildInstructions(scene, "kind");
    expect(text).toContain(`Stay in character as ${scene.persona.name}.`);
  });

  it("is deterministic, so the client can rebuild it for the wrap-up update", () => {
    expect(buildInstructions(scene, "strict")).toBe(buildInstructions(scene, "strict"));
  });

  it("works for every scene in the list, with no placeholder left", () => {
    for (const each of listScenes()) {
      const text = buildInstructions(each, "kind");
      expect(text).toContain(each.openingLine);
      expect(text).not.toContain("{");
    }
  });
});

describe("WRAP_UP_SUFFIX", () => {
  it("is a separate block that can be appended to the instructions", () => {
    expect(WRAP_UP_SUFFIX.startsWith("\n\n")).toBe(true);
    expect(WRAP_UP_SUFFIX).toContain("TIME CHECK: About 30 seconds are left.");
    expect(WRAP_UP_SUFFIX).toContain("Do not ask any new questions.");
  });

  it("appends cleanly to the built instructions", () => {
    const combined = buildInstructions(scene, "kind") + WRAP_UP_SUFFIX;
    expect(combined.endsWith("Do not ask any new questions.")).toBe(true);
  });
});
