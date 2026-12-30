import { z } from "zod";

/**
 * Zod schemas for the shared contract. Only the developer changes this file.
 *
 * The report schema is sent to the model as a structured-output format, so it
 * carries no min/max limits: section 10.2 of the plan enforces those in code
 * after parsing.
 */

export const TrackSchema = z.enum(["interview", "office", "service", "placement"]);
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

/**
 * Phase 2 request schemas (plan task D2 and section 14). Every route parses its
 * body with one of these, strictly, so an unknown field is a 400 rather than
 * something a later reader has to guess about.
 */

export const DifficultySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const CallKindSchema = z.enum(["scene", "placement", "lesson", "extra"]);
export const PlanNameSchema = z.enum(["weekly", "monthly", "quarterly", "pilot"]);
export const ExperienceSchema = z.enum(["student", "fresher", "1_3", "4_plus"]);
export const DailyTargetSchema = z.enum(["light", "full"]);
export const ReminderChannelSchema = z.enum(["none", "push", "email"]);

/** PATCH /api/profile. Every field optional; an empty body is a no-op, not an error. */
export const ProfilePatchSchema = z
  .object({
    displayName: z.string().max(40).nullish(),
    track: TrackSchema.nullish(),
    targetRole: z.string().max(60).nullish(),
    experience: ExperienceSchema.nullish(),
    comfort: z.number().int().min(1).max(4).nullish(),
    dailyTarget: DailyTargetSchema.optional(),
    reminderHour: z.number().int().min(7).max(21).nullish(),
    reminderChannel: ReminderChannelSchema.optional(),
  })
  .strict();
export type ProfilePatch = z.infer<typeof ProfilePatchSchema>;

/** POST /api/consent. Both boxes, and the version the person actually read. */
export const ConsentRequestSchema = z
  .object({
    version: z.string().min(1).max(40),
    ageConfirmed: z.literal(true),
  })
  .strict();

/** POST /api/path. */
export const CreatePathRequestSchema = z
  .object({
    mode: z.enum(["first", "deeper", "new_area"]),
    track: TrackSchema.optional(),
  })
  .strict();

/** POST /api/realtime/token: Phase 1's body plus what the call is for. */
export const RealtimeTokenRequestSchema = z
  .object({
    kind: CallKindSchema.default("scene"),
    sceneId: z.string().min(1).max(80).optional(),
    lessonId: z.string().uuid().optional(),
    tutorStyle: TutorStyleSchema,
  })
  .strict();

/** POST /api/practise/[set]. At most 20 results, one per card in the set. */
export const PractiseResultsSchema = z
  .object({
    key: z.string().min(1).max(80),
    results: z
      .array(z.object({ id: z.string().uuid(), correct: z.boolean() }).strict())
      .max(20),
  })
  .strict();

/** POST /api/push. */
export const PushSubscriptionSchema = z
  .object({
    endpoint: z.string().url().max(500),
    keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }).strict(),
  })
  .strict();

/** POST /api/events. Names from the fixed list in section 15.2; never transcript text. */
export const EventNameSchema = z.enum([
  "signed_in",
  "onboarding_step",
  "onboarding_done",
  "call_started",
  "call_connected",
  "call_ended",
  "call_not_scored",
  "report_ready",
  "report_failed",
  "set_done",
  "target_met",
  "floor_done",
  "season_done",
  "floor_generated",
  "plan_viewed",
  "plan_clicked",
  "limit_hit",
  "reminder_sent",
  "reminder_opened",
]);

export const EventBatchSchema = z
  .object({
    events: z
      .array(
        z
          .object({
            name: EventNameSchema,
            props: z.record(z.string(), z.union([z.string().max(80), z.number(), z.boolean()])).default({}),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();

/** DELETE /api/account. Typed confirmation, as the Settings screen asks for. */
export const DeleteAccountSchema = z.object({ confirm: z.literal("delete") }).strict();

/** The body of every error response. */
export const ApiErrorSchema = z.object({
  code: z.enum([
    "plan_minutes",
    "free_used",
    "day_minutes",
    "lines_busy",
    "service_paused",
    "lesson_locked",
    "consent",
    "season_active",
    "old_version",
    "not_found",
    "unauthorized",
    "rate_limited",
    "invalid",
  ]),
  message: z.string(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorSchema>;
