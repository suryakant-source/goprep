/**
 * The 60-second room: a topic you did not choose and a clock you cannot stop.
 *
 * This is the one thing on the site that needs no account, because it is the honest
 * version of what the product is: you talk, out loud, to a clock. There is no
 * microphone here and the page says so - pretending to listen would be the exact
 * kind of thing this app is built not to do.
 *
 * Pure, so the topics and the clock are a unit test rather than a browser check.
 */

export interface Topic {
  id: string;
  /** What the person is asked to speak about. */
  prompt: string;
  /** A nudge for the second half, when most people run out. */
  nudge: string;
}

export const TOPICS: Topic[] = [
  {
    id: "meeting",
    prompt: "A meeting you sat through that should have been an email. What happened, and what would you have done?",
    nudge: "What did it cost the team? Give one number.",
  },
  {
    id: "proud",
    prompt: "Something at work you are quietly proud of, that nobody noticed.",
    nudge: "Who did it help, and how would you know?",
  },
  {
    id: "disagree",
    prompt: "A time you told your manager they were wrong. How did you say it?",
    nudge: "What did you say first, before the disagreement?",
  },
  {
    id: "handover",
    prompt: "Explain your job to someone joining on Monday, in a way they could repeat to a friend.",
    nudge: "What is the part everyone gets wrong at first?",
  },
  {
    id: "late",
    prompt: "A deadline you missed. Tell it honestly, without excuses and without grovelling.",
    nudge: "What changed in how you plan since then?",
  },
  {
    id: "interview",
    prompt: "Tell me about yourself, for a job you actually want. Ninety seconds, not five minutes.",
    nudge: "Which sentence would you cut if you had to cut one?",
  },
  {
    id: "phone",
    prompt: "A difficult phone call you have to make. Say the first thirty seconds out loud.",
    nudge: "Now say it again without the word 'just'.",
  },
  {
    id: "explain",
    prompt: "Explain what your company does to a smart ten-year-old.",
    nudge: "Where did you want to use jargon, and why?",
  },
  {
    id: "no",
    prompt: "Say no to a request from a senior colleague, and keep the relationship.",
    nudge: "What did you offer instead?",
  },
  {
    id: "raise",
    prompt: "Ask for a raise, in four sentences, with one piece of evidence.",
    nudge: "Say the number out loud. Did you flinch?",
  },
  {
    id: "customer",
    prompt: "A customer is angry about something that is not your fault. Calm them in twenty seconds.",
    nudge: "What did you do with your voice, not your words?",
  },
  {
    id: "tomorrow",
    prompt: "What you will do tomorrow, in the order you will do it, and which one you are dreading.",
    nudge: "Why that one?",
  },
];

/** How long the room lasts. */
export const ROOM_SECONDS = 60;

/**
 * A topic that is not the one already on screen, so "another" never means "the
 * same one again". Deterministic when given a random function, so it can be tested.
 */
export function pickTopic(current: string | null, random: () => number = Math.random): Topic {
  const pool = current === null ? TOPICS : TOPICS.filter((topic) => topic.id !== current);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)));
  return pool[index];
}

/** "0:07", from seconds left. Never negative. */
export function clockLabel(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/** How much of the room is used, 0 to 1, for the ring. */
export function clockFraction(secondsLeft: number): number {
  return Math.min(1, Math.max(0, 1 - secondsLeft / ROOM_SECONDS));
}

export type RoomState = "idle" | "running" | "done";

/** What the screen says, from the state and the clock. */
export function roomLine(state: RoomState, secondsLeft: number): string {
  if (state === "idle") return "Say it out loud. The clock is the only judge.";
  if (state === "done") return "Time. How did that feel?";
  if (secondsLeft > 40) return "Keep going. Nobody is listening but the clock.";
  if (secondsLeft > 20) return "Halfway. Say one more thing you have not said yet.";
  if (secondsLeft > 10) return "Ten seconds left. Land it.";
  return "Finish the sentence, do not stop.";
}
