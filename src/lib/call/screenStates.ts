import type { SceneGoal } from "@/shared/types";

/**
 * What the call screen says in each state (plan 10.5).
 *
 * The words are the plan's own. A person mid-call should never be shown a code, a
 * retry that loses their transcript, or a dead end, so every state here carries at
 * least one action and the connection-lost state promises the transcript is kept,
 * because it is.
 */

export type CallScreenState =
  | "before"
  | "during"
  | "writing"
  | "microphone_blocked"
  | "no_microphone"
  | "lines_busy"
  | "day_minutes_used"
  | "plan_minutes_used"
  | "service_paused"
  | "connection_lost"
  | "cannot_hear"
  | "saving_failed"
  | "in_app_browser";

export interface CallAction {
  label: string;
  kind: "start" | "retry" | "reconnect" | "finish" | "warmup" | "copy-link" | "keep-talking" | "end";
}

export interface CallScreenView {
  title: string | null;
  lines: string[];
  actions: CallAction[];
}

export interface CallFacts {
  /** Today's allowance and what has been used, in minutes. */
  dayMinutes: number;
  /** The plan's allowance and what has been used, in minutes. */
  planMinutes?: number;
  /** "the date the next room fits", as `YYYY-MM-DD`. */
  nextRoomFitsOn?: string;
  /** The browser that would work, for the in-app browser state. */
  browser?: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

/** The line under the title for a state that stops the call, and the way out of it. */
export function callStateView(state: CallScreenState, facts: CallFacts): CallScreenView {
  switch (state) {
    case "microphone_blocked":
      return {
        title: "Your browser is blocking the microphone.",
        lines: ["Allow the microphone in your browser's site settings, then try again."],
        actions: [{ label: "Try again", kind: "retry" }],
      };
    case "no_microphone":
      return {
        title: "We can't find a microphone on this device.",
        lines: ["Check that a microphone is connected, then try again."],
        actions: [{ label: "Try again", kind: "retry" }],
      };
    case "lines_busy":
      return {
        title: "All lines are busy. Try again in a minute.",
        lines: [],
        actions: [
          { label: "Try again", kind: "retry" },
          { label: "Do your warm up", kind: "warmup" },
        ],
      };
    case "day_minutes_used":
      return {
        title: `You've used today's ${facts.dayMinutes} call minutes.`,
        lines: ["They reset at midnight."],
        actions: [{ label: "Do your warm up", kind: "warmup" }],
      };
    case "plan_minutes_used":
      return {
        title: `You've used your ${facts.planMinutes ?? 0} call minutes.`,
        lines: [
          "They free up as older calls pass 30 days.",
          ...(facts.nextRoomFitsOn ? [`Your next room fits on ${shortDate(facts.nextRoomFitsOn)}.`] : []),
        ],
        actions: [{ label: "Do your warm up", kind: "warmup" }],
      };
    case "service_paused":
      return {
        title: "Calls are paused for today.",
        lines: ["Your warm up still counts."],
        actions: [{ label: "Do your warm up", kind: "warmup" }],
      };
    case "connection_lost":
      return {
        title: "We lost the line.",
        lines: ["What you said is saved."],
        actions: [
          { label: "Reconnect", kind: "reconnect" },
          { label: "Finish and get my report", kind: "finish" },
        ],
      };
    case "cannot_hear":
      return {
        title: "We can't hear you.",
        lines: ["Check your mic or tap Mute off."],
        actions: [],
      };
    case "saving_failed":
      return {
        title: "Saving failed.",
        lines: ["Your call is still on this device."],
        actions: [{ label: "Try again", kind: "retry" }],
      };
    case "in_app_browser":
      return {
        title: `Open this page in ${facts.browser ?? "Chrome or Safari"} to use your microphone.`,
        lines: [],
        actions: [{ label: "Copy link", kind: "copy-link" }],
      };
    case "before":
      return {
        title: null,
        lines: ["Find a quiet place. Headphones help."],
        actions: [{ label: "Start call", kind: "start" }],
      };
    case "writing":
      return { title: "Writing your report", lines: ["Saving", "Reading", "Scoring"], actions: [] };
    case "during":
      return { title: null, lines: [], actions: [{ label: "End", kind: "end" }] };
  }
}

/** The three lines that tick while the report is written (10.5). */
export const WRITING_STEPS = ["Saving", "Reading", "Scoring"] as const;

export const MIN_SCORED_SECONDS = 60;

/**
 * Ending early asks once: "End now? Calls under a minute aren't scored." Null means
 * end without asking.
 */
export function endConfirm(elapsedSeconds: number): { question: string; actions: CallAction[] } | null {
  if (elapsedSeconds >= MIN_SCORED_SECONDS) return null;
  return {
    question: "End now? Calls under a minute aren't scored.",
    actions: [
      { label: "Keep talking", kind: "keep-talking" },
      { label: "End call", kind: "end" },
    ],
  };
}

/**
 * The Hint button: "two starter phrases for the first goal, then moves on at each tap"
 * (10.5). After the last goal it keeps showing the last goal's phrases rather than
 * going blank.
 */
export function hintPhrases(goals: Pick<SceneGoal, "starterPhrases">[], taps: number): string[] {
  if (goals.length === 0) return [];
  const index = Math.min(Math.max(0, Math.floor(taps)), goals.length - 1);
  return goals[index].starterPhrases.slice(0, 2);
}
