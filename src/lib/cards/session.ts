import type { WarmupCard } from "./build";

/**
 * One card set, from the first card to the results (plan 10.7).
 *
 * The rules the plan sets for a set, in code:
 * - "The card comes back at the end of the set once." A wrong card is queued again
 *   behind everything else, and only once, so a set always ends.
 * - "Only the first try is saved." A repeat is practice; it changes nothing in the
 *   results that go to `apply_review`, so a lucky second answer cannot move a card.
 * - A filler phrase card has no id and is never saved, so it never appears in the
 *   results even when it is answered.
 *
 * Pure state: the screen holds one of these and hands the answers in.
 */

export interface SessionItem {
  card: WarmupCard;
  /** 1 on the first showing, 2 on the repeat at the end. */
  attempt: 1 | 2;
  /** Identifies the card within the set: the row id, or the filler's position. */
  key: string;
}

export interface CardResult {
  id: string;
  correct: boolean;
}

export interface SessionState {
  /** What is left to ask, in order. */
  queue: SessionItem[];
  /** Distinct cards in the set. */
  cards: number;
  /** Answers given so far, repeats included, for the progress bar. */
  answered: number;
  /** How many items the bar counts: the set plus any repeat added. */
  total: number;
  /** The first answer for each saved card, ready for `apply_review`. */
  results: CardResult[];
  /** How many cards have come back at the end. */
  repeats: number;
  /** True once every item has been answered. */
  complete: boolean;
}

function keyOf(card: WarmupCard, index: number): string {
  return card.id ?? `filler:${index}`;
}

export function startSession(cards: WarmupCard[]): SessionState {
  const queue: SessionItem[] = cards.map((card, index) => ({ card, attempt: 1, key: keyOf(card, index) }));
  return {
    queue,
    cards: cards.length,
    answered: 0,
    total: queue.length,
    results: [],
    repeats: 0,
    complete: queue.length === 0,
  };
}

export function currentItem(session: SessionState): SessionItem | undefined {
  return session.queue[0];
}

/**
 * Answer the card at the front of the set. A first wrong answer queues the card
 * once more at the end; nothing else is recorded for a repeat.
 */
export function answer(session: SessionState, correct: boolean): SessionState {
  const item = session.queue[0];
  if (!item) return session;

  const rest = session.queue.slice(1);
  const results = [...session.results];
  let repeats = session.repeats;
  let total = session.total;
  let queue = rest;

  if (item.attempt === 1) {
    if (item.card.id) results.push({ id: item.card.id, correct });
    if (!correct) {
      queue = [...rest, { card: item.card, attempt: 2, key: item.key }];
      repeats += 1;
      total += 1;
    }
  }

  return {
    ...session,
    queue,
    results,
    repeats,
    total,
    answered: session.answered + 1,
    complete: queue.length === 0,
  };
}

/** How far through the set the person is, 0 to 1, for the progress bar. */
export function progress(session: SessionState): number {
  if (session.total === 0) return 0;
  return session.answered / session.total;
}

/** The results to send to `apply_review`, one entry per saved card. */
export function resultsPayload(session: SessionState): CardResult[] {
  return session.results;
}

/** How many of the first tries were right, for the end of the set. */
export function score(session: SessionState): { right: number; wrong: number } {
  const right = session.results.filter((result) => result.correct).length;
  return { right, wrong: session.results.length - right };
}
