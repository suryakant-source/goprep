import { requireEnv } from "@/lib/env";
import { computeMetrics, type Metrics } from "@/lib/metrics";
import { buildReportInput, REPORT_SYSTEM_PROMPT } from "@/lib/report/buildReportInput";
import { postProcess, type ProcessedReport } from "@/lib/report/postProcess";
import {
  readReportFallbackModel,
  readReportModel,
  readReportProvider,
  reportApiKeyVariable,
} from "@/lib/report/provider";
import { CallReportSchema } from "@/shared/schemas";
import type { Scene, TranscriptTurn } from "@/shared/types";

/**
 * Writing the report (plan 10.2), against whichever provider REPORT_PROVIDER names.
 *
 * Gemini is the default for the pilot because it is the same key as the call. The
 * provider is a module boundary rather than an assumption: the prompt, the metrics
 * and the post-processing are provider-neutral, so moving this to Claude is a
 * branch here and a variable, not a rewrite of the product.
 *
 * Two rules the code enforces rather than trusting the model with:
 * - the numbers in the prompt are ours, measured from the transcript, and the model
 *   is told not to estimate its own;
 * - every "fix" it returns is checked against what the user actually said, and a
 *   quote that is not in the transcript is dropped. A report that invents a quote is
 *   worse than a short report.
 */

export class ReportFailedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReportFailedError";
  }
}


/**
 * The report's shape, in Gemini's schema dialect. Sent with the request so the
 * model is constrained to it, rather than asked politely in the prompt and checked
 * afterwards: the first live report came back as free-form JSON that parsed and then
 * failed validation, which costs a request and tells nobody why.
 */
const GEMINI_REPORT_SCHEMA = {
  type: "OBJECT",
  properties: {
    goals: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          goalId: { type: "STRING" },
          met: { type: "BOOLEAN" },
          evidence: { type: "STRING" },
        },
        required: ["goalId", "met", "evidence"],
      },
    },
    fixes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          said: { type: "STRING" },
          better: { type: "STRING" },
          why: { type: "STRING" },
        },
        required: ["said", "better", "why"],
      },
    },
    phrases: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          phrase: { type: "STRING" },
          whenToUse: { type: "STRING" },
        },
        required: ["phrase", "whenToUse"],
      },
    },
    scores: {
      type: "OBJECT",
      properties: {
        fluency: { type: "INTEGER" },
        clarity: { type: "INTEGER" },
        grammar: { type: "INTEGER" },
        confidence: { type: "INTEGER" },
      },
      required: ["fluency", "clarity", "grammar", "confidence"],
    },
    summary: { type: "STRING" },
  },
  required: ["goals", "fixes", "phrases", "scores", "summary"],
} as const;

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const REQUEST_TIMEOUT_MS = 45_000;

export interface GeneratedReport {
  processed: ProcessedReport;
  metrics: Metrics;
  model: string;
  stars: number;
}

export async function generateReport(
  scene: Scene,
  transcript: TranscriptTurn[],
  userSpeakingMs: number,
  difficulty?: number,
): Promise<GeneratedReport> {
  const provider = readReportProvider();
  const model = readReportModel(provider);
  const metrics = computeMetrics(transcript, userSpeakingMs);
  const input = buildReportInput(scene, transcript, metrics, difficulty);

  const { raw, usedModel } = await callWithFallback(provider, model, input);

  const parsed = CallReportSchema.safeParse(raw);
  if (!parsed.success) {
    // Say which field was wrong: "unexpected shape" cost a round of guessing when
    // the first live report failed validation.
    const first = parsed.error.issues[0];
    const where = first?.path.join(".") || "(root)";
    throw new ReportFailedError(`The report was missing or malformed at ${where}.`);
  }

  const processed = postProcess(parsed.data, scene.goals, transcript);
  const stars = parsed.data.goals.filter((goal) => goal.met).length;

  return { processed, metrics, model: usedModel, stars };
}

/**
 * Models go unavailable, and a 503 from a busy model is not a reason to hand
 * someone an empty report. The first model that answers wins and its name is what
 * gets stored, so a report never claims a model that did not write it.
 *
 * Tonight this was not theoretical: every `gemini-3.x-flash` answered 503 "high
 * demand" while the lite models answered normally.
 */
async function callWithFallback(
  provider: "gemini" | "anthropic",
  primary: string,
  input: string,
): Promise<{ raw: unknown; usedModel: string }> {
  const candidates = provider === "gemini" ? [primary, readReportFallbackModel()] : [primary];
  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      const raw = provider === "gemini" ? await callGemini(model, input) : await callAnthropic(model, input);
      return { raw, usedModel: model };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new ReportFailedError("The report could not be written.");
}

async function callGemini(model: string, input: string): Promise<unknown> {
  const key = requireEnv(reportApiKeyVariable("gemini"));
  const response = await fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: REPORT_SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: input }] }],
      generation_config: {
        response_mime_type: "application/json",
        response_schema: GEMINI_REPORT_SCHEMA,
        // 0, not 0.4: the same call must not get a different score on a retry.
        temperature: 0,
      },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new ReportFailedError(`The report model answered ${response.status}.`);
  }

  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (text.trim() === "") throw new ReportFailedError("The report model returned nothing.");

  try {
    return JSON.parse(text);
  } catch {
    throw new ReportFailedError("The report model returned something that is not JSON.");
  }
}

async function callAnthropic(model: string, input: string): Promise<unknown> {
  const key = requireEnv(reportApiKeyVariable("anthropic"));
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      system: REPORT_SYSTEM_PROMPT,
      messages: [{ role: "user", content: input }],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new ReportFailedError(`The report model answered ${response.status}.`);
  }

  const body = (await response.json()) as { content?: { type: string; text?: string }[] };
  const text = body.content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join("") ?? "";
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  if (cleaned === "") throw new ReportFailedError("The report model returned nothing.");

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new ReportFailedError("The report model returned something that is not JSON.");
  }
}

/** Plan 10.1 step 4: fewer than two user turns is not a call worth reporting on. */
export function tooShortToReport(transcript: TranscriptTurn[]): boolean {
  return transcript.filter((turn) => turn.speaker === "user" && turn.text.trim() !== "").length < 2;
}

export const TOO_SHORT_MESSAGE = "Call too short for a report";
