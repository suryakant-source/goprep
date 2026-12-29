// "service" holds customer-service role-plays. Added in DEVIATIONS.md: the plan put
// the angry-customer scene in the interview track, where it would have shown under
// Interview and defaulted to the Strict style.
export type Track = "interview" | "office" | "service";
export type TutorStyle = "kind" | "strict";

export interface Scene {
  id: string;                 // e.g. "interview_tell_me_about_yourself"
  track: Track;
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
