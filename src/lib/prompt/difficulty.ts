/**
 * The five difficulty blocks (plan 9.1), in one place.
 *
 * They are used twice: as the DIFFICULTY line of a floor request (9.3) and as the
 * replacement for the "around B1 level" sentence in the call's instructions (9.1).
 * Two copies of the same five paragraphs would drift, so there is one.
 */

export const DIFFICULTY_BLOCKS: Record<number, string> = {
  1: "Their English is basic. Use very short, common sentences. Ask one simple question at a time. Wait patiently. If they stop, offer two short choices to pick from.",
  2: "Their English is simple but usable. Speak clearly in short sentences. Ask one question at a time and give them time to finish.",
  3: "They can hold a work conversation. Speak at a normal pace. Ask one follow-up question on each goal.",
  4: "They are comfortable. Speak naturally, use common workplace expressions, and ask for detail when an answer is general.",
  5: "They are strong. Speak as you would to a colleague. Challenge weak points politely and introduce one unexpected question.",
};

export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 5;

/** The block for a difficulty, refusing anything that is not 1 to 5. */
export function difficultyBlock(difficulty: number): string {
  const block = DIFFICULTY_BLOCKS[difficulty];
  if (!block) throw new Error(`difficulty must be 1 to 5, got ${difficulty}`);
  return block;
}
