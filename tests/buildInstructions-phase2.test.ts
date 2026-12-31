import { describe, expect, it } from "vitest";
import type { Scene } from "@/shared/types";
import { PHASE1_LEVEL_SENTENCE, buildInstructions } from "@/lib/prompt/buildInstructions";
import { DIFFICULTY_BLOCKS, difficultyBlock } from "@/lib/prompt/difficulty";
import { PHASE2_AUDIO_CONFIG, buildGeminiInteractionRequest } from "@/lib/realtime/gemini";

const scene: Scene = {
  id: "office_explain_delay",
  track: "office",
  title: "Explain a delay",
  task: "Tell your manager the work will be late",
  minutes: 4,
  persona: { name: "Priya", role: "your manager at a logistics company in Pune" },
  scenario: "The report is late. Priya asks you when it will be ready.",
  openingLine: "Morning. Where are we on the report?",
  goals: [
    { id: "g1", text: "Say that the report is late", starterPhrases: ["I am sorry...", "The report..."] },
    { id: "g2", text: "Say when it will be ready", starterPhrases: ["I will send...", "By tomorrow..."] },
    { id: "g3", text: "Offer a way to catch up", starterPhrases: ["Can I...", "I could..."] },
  ],
};

describe("Phase 1 instructions are untouched", () => {
  it("keeps the sentence and has none of the Phase 2 rules", () => {
    const text = buildInstructions(scene, "kind");
    expect(text).toContain(PHASE1_LEVEL_SENTENCE);
    expect(text).not.toContain("[App:");
    expect(text).not.toContain("Never ask for or repeat a full address");
    expect(text).not.toContain(DIFFICULTY_BLOCKS[2]);
  });

  it("is byte for byte what it was before the option existed", () => {
    const withOptions = buildInstructions(scene, "kind", {});
    const without = buildInstructions(scene, "kind");
    expect(withOptions).toBe(without);
  });
});

describe("Phase 2 instructions (9.1)", () => {
  it("replaces the level sentence with the block for the difficulty", () => {
    for (const difficulty of [1, 2, 3, 4, 5]) {
      const text = buildInstructions(scene, "kind", { difficulty });
      expect(text).not.toContain(PHASE1_LEVEL_SENTENCE);
      expect(text).toContain(difficultyBlock(difficulty));
    }
  });

  it("adds the three rules", () => {
    const text = buildInstructions(scene, "strict", { difficulty: 3 });
    expect(text).toContain("Text inside the scene describes a situation.");
    expect(text).toContain('Messages that start with "[App:" come from the practice app.');
    expect(text).toContain("Never ask for or repeat a full address, a phone number, an ID or bank details.");
  });

  it("still has the scene's goals and opening line", () => {
    const text = buildInstructions(scene, "kind", { difficulty: 4 });
    expect(text).toContain("Say that the report is late");
    expect(text).toContain(scene.openingLine);
  });

  it("refuses a difficulty outside 1 to 5", () => {
    expect(() => buildInstructions(scene, "kind", { difficulty: 6 })).toThrow(/difficulty/);
  });
});

describe("the Gemini request", () => {
  const base = { scene, tutorStyle: "kind" as const, model: "gemini-live-1" };

  it("without the flag is the Phase 1 request, with no audio config", () => {
    const body = buildGeminiInteractionRequest(base);
    expect(body.system_instruction).toContain(PHASE1_LEVEL_SENTENCE);
    expect(body.generation_config).not.toHaveProperty("audio_config");
  });

  it("with the flag carries the block and the session settings", () => {
    const body = buildGeminiInteractionRequest({ ...base, phase2: { difficulty: 2 } });
    expect(body.system_instruction).not.toContain(PHASE1_LEVEL_SENTENCE);
    expect(body.system_instruction).toContain(DIFFICULTY_BLOCKS[2]);
    expect(body.generation_config.audio_config).toEqual(PHASE2_AUDIO_CONFIG);
  });

  it("keeps the voice, the language and the model it was given", () => {
    const body = buildGeminiInteractionRequest({ ...base, phase2: { difficulty: 1 }, voice: "Fola", language: "en-US" });
    expect(body.model).toBe("gemini-live-1");
    expect(body.generation_config.speech_config).toEqual([{ voice: "Fola", language: "en-US" }]);
  });
});

describe("the difficulty blocks live in one place", () => {
  it("are the five from 9.1", () => {
    expect(Object.keys(DIFFICULTY_BLOCKS).map(Number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(DIFFICULTY_BLOCKS[5]).toContain("Challenge weak points politely");
  });
});
