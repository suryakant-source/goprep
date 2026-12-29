import { describe, expect, it } from "vitest";
import { computeMetrics } from "@/lib/metrics";
import { buildReportInput, REPORT_SYSTEM_PROMPT } from "@/lib/report/buildReportInput";
import { NO_VERIFIED_FIXES_NOTE, normalizeForMatch, postProcess } from "@/lib/report/postProcess";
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

describe("postProcess shape", () => {
  it("trims the fixes to three and the phrases to five", () => {
    const { report: processed } = postProcess(report(), scene.goals, transcript);
    expect(processed.fixes).toHaveLength(3);
    expect(processed.phrases).toHaveLength(5);
    expect(processed.fixes[2].said).toBe("um");
  });

  it("clamps scores to 1..5", () => {
    const { report: processed } = postProcess(
      report({ scores: { fluency: 99, clarity: 0, grammar: 7, confidence: -3 } }),
      scene.goals,
      transcript,
    );
    expect(processed.scores).toEqual({ fluency: 5, clarity: 1, grammar: 5, confidence: 1 });
  });

  it("counts stars from the goals that were met", () => {
    expect(postProcess(report(), scene.goals, transcript).stars).toBe(2);
    const allMet = report({
      goals: [
        { goalId: "g1", met: true, evidence: "a" },
        { goalId: "g2", met: true, evidence: "b" },
        { goalId: "g3", met: true, evidence: "c" },
      ],
    });
    expect(postProcess(allMet, scene.goals, transcript).stars).toBe(3);
  });

  it("keeps exactly the three scene goals, in order, even when the model repeats or drops one", () => {
    const messy = report({
      goals: [
        { goalId: "g2", met: true, evidence: "b" },
        { goalId: "g2", met: true, evidence: "b again" },
      ],
    });
    const { report: processed } = postProcess(messy, scene.goals, transcript);
    expect(processed.goals.map((goal) => goal.goalId)).toEqual(["g1", "g2", "g3"]);
    expect(processed.goals[0].met).toBe(false);
    expect(processed.goals[0].evidence).toContain(scene.goals[0].text);
    expect(processed.goals[1].met).toBe(true);
  });

  it("never reports more than three stars", () => {
    expect(postProcess(report(), scene.goals, transcript).stars).toBe(2);
  });
});

describe("quote verification", () => {
  it("keeps a fix whose quote is really in a user turn", () => {
    const { report: processed, droppedFixes } = postProcess(report(), scene.goals, transcript);
    expect(processed.fixes.map((fix) => fix.said)).toContain("I have a doubt");
    expect(droppedFixes).toBe(1); // "a fourth fix" was never said
  });

  it("drops a fix quoting words the user never said", () => {
    const invented = report({
      fixes: [
        { said: "I am a team player with strong leadership", better: "x", why: "y" },
        { said: "I have a doubt", better: "I have a question", why: "Clearer." },
      ],
    });
    const { report: processed, droppedFixes } = postProcess(invented, scene.goals, transcript);
    expect(processed.fixes).toHaveLength(1);
    expect(processed.fixes[0].said).toBe("I have a doubt");
    expect(droppedFixes).toBe(1);
  });

  it("drops a fix that quotes the AI rather than the user", () => {
    const aiQuote = report({
      fixes: [{ said: "why do you want to join us", better: "x", why: "y" }],
    });
    const { report: processed } = postProcess(aiQuote, scene.goals, transcript);
    expect(processed.fixes).toHaveLength(0);
  });

  it("keeps a real quote that differs only in case, spacing or punctuation", () => {
    const variants = report({
      fixes: [
        { said: "I AM WORKING HERE SINCE 2021", better: "x", why: "y" },
        { said: "I am  working   here since 2021!", better: "x", why: "y" },
        { said: "“I have a doubt”", better: "x", why: "y" },
      ],
    });
    const { report: processed, droppedFixes } = postProcess(variants, scene.goals, transcript);
    expect(droppedFixes).toBe(0);
    expect(processed.fixes).toHaveLength(3);
  });

  it("verifies before trimming, so an invented quote does not use up one of the three slots", () => {
    const mixed = report({
      fixes: [
        { said: "totally invented sentence", better: "x", why: "y" },
        { said: "I am working here since 2021", better: "x", why: "y" },
        { said: "I have a doubt", better: "x", why: "y" },
        { said: "I am good at listening", better: "x", why: "y" },
      ],
    });
    const { report: processed } = postProcess(mixed, scene.goals, transcript);
    expect(processed.fixes).toHaveLength(3);
    expect(processed.fixes.map((fix) => fix.said)).not.toContain("totally invented sentence");
  });

  it("says so in the summary when every fix was dropped, rather than returning a silent empty list", () => {
    const allInvented = report({
      fixes: [
        { said: "words nobody said", better: "x", why: "y" },
        { said: "more words nobody said", better: "x", why: "y" },
      ],
    });
    const { report: processed, droppedFixes } = postProcess(allInvented, scene.goals, transcript);
    expect(processed.fixes).toEqual([]);
    expect(droppedFixes).toBe(2);
    expect(processed.summary).toContain(NO_VERIFIED_FIXES_NOTE);
    expect(processed.summary).toContain("You spoke clearly.");
  });

  it("leaves the summary alone when no fixes were suggested at all", () => {
    const none = report({ fixes: [] });
    const { report: processed } = postProcess(none, scene.goals, transcript);
    expect(processed.fixes).toEqual([]);
    expect(processed.summary).toBe("You spoke clearly. Work on pacing.");
  });

  it("does not verify phrases, which are suggestions and not quotes", () => {
    const { report: processed } = postProcess(report(), scene.goals, transcript);
    expect(processed.phrases).toHaveLength(5);
  });

  it("normalises text the same way on both sides", () => {
    expect(normalizeForMatch("  I don’t   KNOW!  ")).toBe("i don't know");
    expect(normalizeForMatch("2021,")).toBe("2021");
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
  it("turns a transcript into a prompt and a verified report without a key or a database", () => {
    const metrics = computeMetrics(transcript, 45_000);
    const input = buildReportInput(scene, transcript, metrics);
    expect(input).toContain("I am working here since 2021");

    const processed = postProcess(report(), scene.goals, transcript);
    expect(processed.stars).toBe(2);
    expect(processed.report.fixes).toHaveLength(3);
    expect(processed.droppedFixes).toBe(1);
    expect(processed.report.goals).toHaveLength(3);
    expect(processed.report.scores.fluency).toBe(3);
  });
});

describe("report provider", () => {
  it("defaults to Gemini, so one key covers the pilot", async () => {
    const { DEFAULT_REPORT_PROVIDER, readReportProvider } = await import("@/lib/report/provider");
    delete process.env.REPORT_PROVIDER;
    expect(DEFAULT_REPORT_PROVIDER).toBe("gemini");
    expect(readReportProvider()).toBe("gemini");
  });

  it("switches to Anthropic from the environment and back to the default for anything else", async () => {
    const { readReportProvider } = await import("@/lib/report/provider");
    process.env.REPORT_PROVIDER = "anthropic";
    expect(readReportProvider()).toBe("anthropic");
    process.env.REPORT_PROVIDER = "nonsense";
    expect(readReportProvider()).toBe("gemini");
    delete process.env.REPORT_PROVIDER;
  });

  it("names the key each provider needs and defaults each to its own model", async () => {
    const { DEFAULT_REPORT_MODEL, readReportModel, reportApiKeyVariable } = await import(
      "@/lib/report/provider"
    );
    expect(reportApiKeyVariable("gemini")).toBe("GOOGLE_AI_STUDIO_API_KEY");
    expect(reportApiKeyVariable("anthropic")).toBe("ANTHROPIC_API_KEY");
    delete process.env.REPORT_MODEL;
    expect(readReportModel("gemini")).toBe(DEFAULT_REPORT_MODEL.gemini);
    expect(readReportModel("anthropic")).toBe(DEFAULT_REPORT_MODEL.anthropic);
  });
});
