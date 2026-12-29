import { z } from "zod";

/**
 * Zod schemas for the shared contract. Only the developer changes this file.
 *
 * The report schema is sent to the model as a structured-output format, so it
 * carries no min/max limits: section 10.2 of the plan enforces those in code
 * after parsing.
 */

export const TrackSchema = z.enum(["interview", "office", "service"]);
export const TutorStyleSchema = z.enum(["kind", "strict"]);
export const SpeakerSchema = z.enum(["user", "ai"]);
export const CallStatusSchema = z.enum(["started", "completed", "failed"]);

export const SceneGoalSchema = z.object({
  id: z.string(),
  text: z.string(),
  starterPhrases: z.array(z.string()),
});

export const SceneSchema = z.object({
  id: z.string(),
  track: TrackSchema,
  title: z.string(),
  task: z.string(),
  minutes: z.number(),
  persona: z.object({
    name: z.string(),
    role: z.string(),
  }),
  scenario: z.string(),
  openingLine: z.string(),
  // Exactly three goals, as in the Scene type.
  goals: z.tuple([SceneGoalSchema, SceneGoalSchema, SceneGoalSchema]),
});

export const TranscriptTurnSchema = z.object({
  itemId: z.string(),
  speaker: SpeakerSchema,
  text: z.string(),
  order: z.number(),
});

export const CompleteCallRequestSchema = z.object({
  transcript: z.array(TranscriptTurnSchema),
  durationSec: z.number(),
  userSpeakingMs: z.number(),
  endedBy: z.enum(["user", "timer", "error"]),
  eventsSeen: z.number().int().min(0).optional(),
});

export const CallReportSchema = z.object({
  goals: z.array(z.object({
    goalId: z.string(),        // "g1" | "g2" | "g3"
    met: z.boolean(),
    evidence: z.string(),      // short quote of what the user said, or why it was not met
  })),
  fixes: z.array(z.object({
    said: z.string(),          // the user's exact words from the transcript
    better: z.string(),        // a natural way to say it
    why: z.string(),           // one short reason in simple English
  })),
  phrases: z.array(z.object({
    phrase: z.string(),
    whenToUse: z.string(),
  })),
  scores: z.object({
    fluency: z.number().int(),
    clarity: z.number().int(),
    grammar: z.number().int(),
    confidence: z.number().int(),
  }),
  summary: z.string(),         // 2 sentences: one strength, one thing to work on
});
export type CallReport = z.infer<typeof CallReportSchema>;
