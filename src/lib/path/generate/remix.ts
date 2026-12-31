import type { Scene } from "@/shared/types";

/**
 * The remix (plan 7.4): "take the catalogue scene the person finished longest ago,
 * set difficulty one step higher (5 at most), and add one twist sentence to the end
 * of scenario. No model call. This must work with the network off, and a test
 * proves it."
 *
 * So this file imports nothing that can reach the network, and `remixScene` takes
 * its id and twist from the caller instead of generating or fetching them. The
 * test in `tests/remix-offline.test.ts` makes fetch throw and proves the remix
 * still comes out.
 *
 * One deliberate exception to the checks: rule 5 of 7.4 refuses a title from the
 * person's last 32 lessons, and a remix is by definition a scene they have already
 * done. The remix is the fallback that keeps the path moving when generation fails,
 * so its repeated title is the point, not an oversight. It is not run through
 * `checkScene`; its scenario and twist are checked by construction.
 */

/** The twists from 7.3, as sentences to append to a scenario. */
export const TWISTS = {
  gentle: [
    "They are in a hurry.",
    "They mishear a key fact.",
    "They ask for an example.",
    "They change the topic once.",
    "They are friendly but unsure.",
    "The line was bad and they need a summary.",
  ],
  hard: [
    "They disagree politely.",
    "New information arrives half way.",
    "They push back twice.",
    "Two people want different things, and you hear one voice reporting the other's view.",
    "They ask a question you cannot answer.",
    "They want it done sooner.",
  ],
} as const;

export const MAX_DIFFICULTY = 5;

export interface RemixInput {
  scene: Scene;
  /** The difficulty the catalogue scene was played at. */
  difficulty: number;
  /** Which twist to add. A gentle one for a room, a hard one for the corner office. */
  twist: string;
  /** The new scene's id: gen_<uuid>, made by the caller. */
  id: string;
}

export interface RemixResult {
  scene: Scene;
  difficulty: number;
}

/** One step harder, never past 5. */
export function harder(difficulty: number): number {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > MAX_DIFFICULTY) {
    throw new Error(`difficulty must be a whole number from 1 to 5, got ${difficulty}`);
  }
  return Math.min(MAX_DIFFICULTY, difficulty + 1);
}

/** The catalogue scene, one step harder, with the twist sentence at the end of its scenario. */
export function remixScene({ scene, difficulty, twist, id }: RemixInput): RemixResult {
  const sentence = twist.trim();
  if (!sentence) throw new Error("a remix needs a twist sentence");
  const scenario = `${scene.scenario.trim()} ${sentence}`;
  return {
    scene: { ...scene, id, scenario },
    difficulty: harder(difficulty),
  };
}

export interface FinishedLesson {
  scene: Scene;
  difficulty: number;
  /** ISO timestamp of when it was finished. */
  doneAt: string;
}

/**
 * The catalogue scene the person finished longest ago, which is the remix source
 * (7.4). Ties are broken by scene id so the same history always picks the same
 * scene.
 */
export function remixSource(lessons: FinishedLesson[]): FinishedLesson | undefined {
  const sorted = [...lessons].sort((a, b) => {
    if (a.doneAt !== b.doneAt) return a.doneAt < b.doneAt ? -1 : 1;
    return a.scene.id < b.scene.id ? -1 : 1;
  });
  return sorted[0];
}
