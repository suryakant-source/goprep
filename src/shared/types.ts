// "service" holds customer-service role-plays. Added in DEVIATIONS.md: the plan put
// the angry-customer scene in the interview track, where it would have shown under
// Interview and defaulted to the Strict style.
export type Track = "interview" | "office" | "service" | "placement";
export type TutorStyle = "kind" | "strict";

export interface Scene {
  id: string;                 // e.g. "interview_tell_me_about_yourself"
  track: Track;               // "placement" only for the placement call, which is not in the catalogue
  title: string;              // shown on the scene card
  task: string;               // one line shown under the title
  minutes: number;            // 3 to 5
  persona: {
    name: string;             // e.g. "Riya"
    role: string;             // e.g. "HR interviewer at a mid-size Indian IT company"
  };
  scenario: string;           // 2-3 sentences of setting for the AI
  openingLine: string;        // what the AI says first
  goals: [SceneGoal, SceneGoal, SceneGoal]; // always exactly 3
}

export interface SceneGoal {
  id: string;                 // "g1" | "g2" | "g3"
  text: string;               // what the USER must do, e.g. "Say what you finished yesterday"
  starterPhrases: string[];   // 2 phrases shown by the Hint button
}

export type Speaker = "user" | "ai";

export interface TranscriptTurn {
  itemId: string;             // OpenAI conversation item id
  speaker: Speaker;
  text: string;
  order: number;              // 0-based position in the conversation
}

export type CallStatus = "started" | "completed" | "failed";

export interface CompleteCallRequest {
  // body of POST /api/calls/[callId]/complete
  transcript: TranscriptTurn[];
  durationSec: number;        // wall-clock call length
  userSpeakingMs: number;     // summed from speech_started/speech_stopped
  endedBy: "user" | "timer" | "error";
  /**
   * How many events the browser received from the voice service. Optional and
   * diagnostic: when a call produces no transcript, this is the difference between
   * "nobody spoke" and "the events never reached us", and it is the only place that
   * difference can be recorded without a browser console.
   */
  eventsSeen?: number;
}

export interface TokenResponse {
  // body returned by POST /api/realtime/token
  callId: string;
  clientSecret: string;       // short-lived provider token for the browser
  interactionId: string;      // the provider session the browser negotiates against
  model: string;
  minutes: number;
}

/**
 * Phase 2's shared contract (plan task D2).
 *
 * These are the shapes the two coding agents build against: agent A renders them,
 * agent B produces them from the database. Nothing here decides a rule - the rules
 * live in SQL (streaks, XP, limits) and in lib/scoring - these are only what crosses
 * the boundary.
 */

export type Difficulty = 1 | 2 | 3 | 4 | 5;

/** What a call is for. `lesson` is a room on the path, `extra` is practice after the target. */
export type CallKind = "scene" | "placement" | "lesson" | "extra";

export type SkillName = "fluency" | "clarity" | "grammar" | "confidence";

export type StepName = "warmup" | "call" | "fixes";

export type PlanName = "weekly" | "monthly" | "quarterly" | "pilot";

export type LessonStatus = "locked" | "open" | "done";

/** One scored call (plan 6.2). The model fills the rubric; the code decides the number. */
export interface CallScore {
  score: number;                                        // 0 to 100
  parts: { task: number; language: number; delivery: number | null };
  skills: Record<SkillName, number>;                    // 0 to 100
  stars: 0 | 1 | 2 | 3;                                 // goals met
  scoreVersion: number;
}

/** One room on the path, as a screen needs it. The whole scene is stored; this is the summary. */
export interface LessonView {
  id: string;
  seasonId: string;
  chapter: number;                                      // 1 to 4: the floor
  position: number;                                     // 1 to 3 rooms, 4 the corner office
  title: string;
  task: string;
  minutes: number;
  persona: { name: string; role: string };
  difficulty: Difficulty;
  status: LessonStatus;
  bestStars: number;                                    // 0 to 3
  bestScore: number | null;
  goals: string[];                                      // the three things to do out loud
  isCornerOffice: boolean;                              // position 4
}

/** A building: 16 rooms, four floors. */
export interface SeasonView {
  id: string;
  number: number;
  track: Track;
  title: string;
  goalText: string;
  status: "active" | "done";
  lessons: LessonView[];
}

export interface StreakView {
  current: number;
  longest: number;
  restDays: number;                                     // 0 to 2 left
  countedToday: boolean;
}

/** What is left of the free taste or the plan (plan 11.3). */
export interface MinutesView {
  plan: PlanName | null;
  planEndsAt: string | null;                            // ISO, null when free
  secondsPer30d: number | null;
  usedSec: number;
  leftSec: number;
}

export interface TodayStep {
  step: StepName;
  title: string;
  detail: string;                                       // "5 cards, 2 min" / "Explain a Delay, 4 min"
  state: "todo" | "done" | "locked" | "failed";
}

/** Everything the Today screen draws (plan 10.3). */
export interface TodayView {
  day: string;                                          // the Asia/Kolkata date, yyyy-mm-dd
  target: "light" | "full";
  steps: TodayStep[];
  targetMet: boolean;
  streak: StreakView;
  minutes: MinutesView;
  nextLesson: LessonView | null;
  lastScore: number | null;
  reportFailedCallId: string | null;                    // set when today's report needs a retry
}

/** One practice card (plan 7.5). */
export interface ReviewCard {
  id: string;
  kind: "fix" | "phrase";
  prompt: string;                                       // what they said, or when to use the phrase
  answer: string;                                       // the better version, or the phrase
  why: string;
  box: number;                                          // 0 to 6; 6 is learned
  dueOn: string | null;                                 // yyyy-mm-dd, null when learned
  sourceCallId: string | null;
}

/** What the Plan screen shows (plan 10.11). */
export interface PlanView {
  plan: PlanName | null;
  source: "careermonke" | "manual" | null;
  startsAt: string | null;
  endsAt: string | null;
  secondsPer30d: number | null;
  usedSec: number;
  leftSec: number;
  renewsItself: false;                                  // Phase 2 has no auto-renewal
}

/**
 * The stable error codes of section 14. The message is shown as it is; the code is
 * what a screen switches on.
 */
export type ApiErrorCode =
  | "plan_minutes"
  | "free_used"
  | "day_minutes"
  | "lines_busy"
  | "service_paused"
  | "lesson_locked"
  | "consent"
  | "season_active"
  | "old_version"
  | "not_found"
  | "unauthorized"
  | "rate_limited"
  | "invalid";

export interface ApiError {
  code: ApiErrorCode;
  message: string;
}
