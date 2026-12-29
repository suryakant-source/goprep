import { describe, expect, it } from "vitest";
import { computeMetrics } from "@/lib/metrics";
import { buildReportInput, REPORT_SYSTEM_PROMPT } from "@/lib/report/buildReportInput";
import { postProcess } from "@/lib/report/postProcess";
import { getScene } from "@/lib/scenes";
import type { CallReport } from "@/shared/schemas";
import type { TranscriptTurn } from "@/shared/types";

const scene = getScene("interview_hr_round");

function turn(order: number, speaker: "user" | "ai", text: string): TranscriptTurn {
  return { itemId: `item_${order}`, speaker, text, order };
}

const transcript: TranscriptTurn[] = [
  turn(0, "ai", "So, why do you want to join us?"),
  turn(1, "user", "I am working here since 2021 in support, um, and I want to grow."),
  turn(2, "ai", "What is one strength you would bring?"),
  turn(3, "user", "I have a doubt about that question, actually I am good at listening."),
];

function report(overrides: Partial<CallReport> = {}): CallReport {
  return {
    goals: [
      { goalId: "g1", met: true, evidence: "I want to grow." },
      { goalId: "g2", met: false, evidence: "No example given." },
      { goalId: "g3", met: true, evidence: "I am good at listening." },
    ],
    fixes: [
      { said: "I am working here since 2021", better: "I have been working here since 2021", why: "Use present perfect." },
      { said: "I have a doubt", better: "I have a question", why: "Doubt sounds like disbelief." },
      { said: "um", better: "Pause instead", why: "Filler." },
      { said: "a fourth fix", better: "should be trimmed", why: "only three survive." },
    ],
    phrases: Array.from({ length: 6 }, (_, index) => ({ phrase: `phrase ${index}`, whenToUse: "somewhere" })),
    scores: { fluency: 3, clarity: 4, grammar: 3, confidence: 2 },
    summary: "You spoke clearly. Work on pacing.",
    ...overrides,
  };
}

describe("postProcess", () => {
  it("trims the fixes to three and the phrases to five", () => {
    const { report: processed } = postProcess(report(), scene.goals);
    expect(processed.fixes).toHaveLength(3);
    expect(processed.phrases).toHaveLength(5);
    expect(processed.fixes[2].said).toBe("um");
  });

  it("clamps scores to 1..5", () => {
    const { report: processed } = postProcess(
      report({ scores: { fluency: 99, clarity: 0, grammar: 7, confidence: -3 } }),
      scene.goals,
    );
    expect(processed.scores).toEqual({ fluency: 5, clarity: 1, grammar: 5, confidence: 1 });
  });

  it("counts stars from the goals that were met", () => {
    expect(postProcess(report(), scene.goals).stars).toBe(2);
    const allMet = report({
      goals: [
        { goalId: "g1", met: true, evidence: "a" },
        { goalId: "g2", met: true, evidence: "b" },
        { goalId: "g3", met: true, evidence: "c" },
      ],
    });
    expect(postProcess(allMet, scene.goals).stars).toBe(3);
  });

  it("keeps exactly the three scene goals, in order, even when the model repeats or drops one", () => {
    const messy = report({
      goals: [
        { goalId: "g2", met: true, evidence: "b" },
        { goalId: "g2", met: true, evidence: "b again" },
      ],
    });
    const { report: processed } = postProcess(messy, scene.goals);
    expect(processed.goals.map((goal) => goal.goalId)).toEqual(["g1", "g2", "g3"]);
    expect(processed.goals[0].met).toBe(false);
    expect(processed.goals[0].evidence).toContain(scene.goals[0].text);
    expect(processed.goals[1].met).toBe(true);
  });

  it("never reports more than three stars", () => {
    const duplicates = report({
      goals: [
        { goalId: "g1", met: true, evidence: "a" },
        { goalId: "g2", met: true, evidence: "b" },
        { goalId: "g3", met: true, evidence: "c" },
      ],
    });
    expect(postProcess(duplicates, scene.goals).stars).toBe(3);
  });
});

describe("buildReportInput", () => {
  const metrics = computeMetrics(transcript, 45_000);
  const input = buildReportInput(scene, transcript, metrics);

  it("names the scene and the AI's role", () => {
    expect(input).toContain(`SCENE: ${scene.title}.`);
    expect(input).toContain(`${scene.persona.name}, ${scene.persona.role}`);
  });

  it("lists the three goals by id", () => {
    for (const goal of scene.goals) {
      expect(input).toContain(`${goal.id}: ${goal.text}`);
    }
  });

  it("quotes the detected slips", () => {
    expect(metrics.slips.length).toBeGreaterThan(0);
    expect(input).toContain(`- "${metrics.slips[0].said}" -> "${metrics.slips[0].better}"`);
  });

  it("gives the transcript in order with AI and USER labels", () => {
    const lines = input.split("TRANSCRIPT:\n")[1].split("\n");
    expect(lines[0]).toBe(`AI: ${transcript[0].text}`);
    expect(lines[1]).toBe(`USER: ${transcript[1].text}`);
    expect(lines).toHaveLength(transcript.length);
  });

  it("puts the measured pace and filler counts in the prompt", () => {
    expect(input).toContain(`Pace: ${metrics.wordsPerMinute} words per minute`);
    expect(input).toContain(`Fillers: ${metrics.fillerCount} in ${metrics.userWords} words`);
  });

  it("says so when there is not enough speech to measure pace", () => {
    const shortMetrics = computeMetrics(transcript, 5_000);
    expect(buildReportInput(scene, transcript, shortMetrics)).toContain(
      "Pace: not enough speech to measure.",
    );
  });

  it("says so when no slips were detected", () => {
    const clean = [turn(0, "user", "I have been working here since 2021.")];
    const cleanMetrics = computeMetrics(clean, 30_000);
    expect(cleanMetrics.slips).toHaveLength(0);
    expect(buildReportInput(scene, clean, cleanMetrics)).toContain("(none detected)");
  });

  it("says so when no fillers were counted", () => {
    const clean = [turn(0, "user", "I have been working here since 2021.")];
    const cleanMetrics = computeMetrics(clean, 30_000);
    expect(buildReportInput(scene, clean, cleanMetrics)).toContain("Fillers: none counted.");
  });

  it("ships a system prompt that tells the model to copy quotes exactly", () => {
    expect(REPORT_SYSTEM_PROMPT).toContain("Never invent quotes.");
    expect(REPORT_SYSTEM_PROMPT).toContain("Mark a goal as met only if the user clearly did it");
  });
});

describe("fixture transcript end to end", () => {
  it("turns a transcript into a prompt and a processed report without a key or a database", () => {
    const metrics = computeMetrics(transcript, 45_000);
    const input = buildReportInput(scene, transcript, metrics);
    expect(input).toContain("I am working here since 2021");

    const processed = postProcess(report(), scene.goals);
    expect(processed.stars).toBe(2);
    expect(processed.report.fixes).toHaveLength(3);
    expect(processed.report.goals).toHaveLength(3);
    expect(processed.report.scores.fluency).toBe(3);
  });
});
