import type { CardKind } from "./build";

/**
 * The Phrases screen (plan 10.9).
 *
 * "Search box; filter chips All, To fix, To keep; a list with the phrase, when to
 * use it, and 'back in 3 days' or 'learned'."
 *
 * Every card a person has made is on this list: a fix is a thing to fix, a phrase
 * is a thing to keep. The due line comes from the card's box and its due date, so
 * the screen never guesses when a card comes back.
 */

export type PhraseGroup = "to-fix" | "to-keep";
export type PhraseFilter = "all" | "to-fix" | "to-keep";

export interface PhraseCard {
  id: string;
  kind: CardKind;
  /** fix: what they said. phrase: when to use it. */
  prompt: string;
  /** fix: the better version. phrase: the phrase. */
  answer: string;
  box: number;
  dueOn: string | null;
}

export interface PhraseItem {
  id: string;
  /** The line shown in the list: the better version for a fix, the phrase for a phrase. */
  text: string;
  /** The second line: why it is better, or when to use it. */
  detail: string;
  group: PhraseGroup;
  /** "back in 3 days", "back tomorrow", "due today", or "learned". */
  due: string;
  learned: boolean;
}

/** Box 6 is learned: the card never comes back (plan 7.5). */
export const LEARNED_BOX = 6;

export function groupOf(kind: CardKind): PhraseGroup {
  return kind === "fix" ? "to-fix" : "to-keep";
}

/** Whole days from one `YYYY-MM-DD` to another, counted in UTC so a timezone cannot shift it. */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

/** The line under a card on the Phrases list. */
export function dueText(card: Pick<PhraseCard, "box" | "dueOn">, today: string): string {
  if (card.box >= LEARNED_BOX) return "learned";
  if (!card.dueOn) return "learned";
  const days = daysBetween(today, card.dueOn);
  if (days <= 0) return "due today";
  if (days === 1) return "back tomorrow";
  return `back in ${days} days`;
}

function matches(item: PhraseItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return `${item.text} ${item.detail}`.toLowerCase().includes(needle);
}

/**
 * The list, newest first within each group, filtered by the chip and the search
 * box. Learned cards stay on the list: a person should be able to find something
 * they have learned, and the due line says so.
 */
export function phraseList(
  cards: PhraseCard[],
  options: { today: string; filter?: PhraseFilter; query?: string },
): PhraseItem[] {
  const filter = options.filter ?? "all";
  const items = cards.map((card) => {
    const item: PhraseItem = {
      id: card.id,
      text: card.answer,
      detail: card.prompt,
      group: groupOf(card.kind),
      due: dueText(card, options.today),
      learned: card.box >= LEARNED_BOX,
    };
    return item;
  });

  return items
    .filter((item) => filter === "all" || item.group === filter)
    .filter((item) => matches(item, options.query ?? ""));
}

/** How many cards sit under each chip, for the chip labels. */
export function phraseCounts(cards: PhraseCard[]): Record<PhraseFilter, number> {
  const toFix = cards.filter((card) => card.kind === "fix").length;
  return { all: cards.length, "to-fix": toFix, "to-keep": cards.length - toFix };
}
