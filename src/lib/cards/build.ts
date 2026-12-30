import type { CallReport } from "@/shared/schemas";

/**
 * Review cards (plan 7.5 and 10.7).
 *
 * A scored call leaves cards behind: up to three fixes and up to two phrases,
 * due the next day. A card's box decides how it comes back, so the same card
 * gets harder the better it is known. The warm up is five cards at most, due
 * ones first, topped up with phrases from the next room when the person has not
 * made enough cards yet.
 *
 * Everything here is pure. The routes insert what this returns; nothing here
 * touches the database, and nothing here invents a quote: the fixes come from a
 * report that has already been checked against the transcript.
 */

export type CardKind = "fix" | "phrase";
export type CardType = "choose" | "build" | "say";

/** A card as it will be inserted. Box 0 is a card that has never been seen. */
export interface NewCard {
  kind: CardKind;
  /** fix: what they said. phrase: when to use it. */
  prompt: string;
  /** fix: the better version. phrase: the phrase itself. */
  answer: string;
  why: string;
  /** The day it comes back: the day after the call. */
  dueOn: string;
  box: 0;
}

export const MAX_FIX_CARDS = 3;
export const MAX_PHRASE_CARDS = 2;
export const WARMUP_SIZE = 5;
/** Above this, a build card is too long to tap word by word, so it is a choose card. */
export const MAX_BUILD_WORDS = 12;
/** Box 6 means learned: the card is never due again. */
export const LEARNED_BOX = 6;

/** `YYYY-MM-DD` plus one day, in UTC so a date never slips a day at a timezone edge. */
export function nextDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + 1));
  return next.toISOString().slice(0, 10);
}

/**
 * The cards a finished report leaves behind: up to three fixes and up to two
 * phrases, all due the day after the call.
 *
 * A repeated answer is dropped here as well as by the table's unique key, so one
 * report cannot make the insert fail against itself.
 */
export function cardsFromReport(report: CallReport, day: string): NewCard[] {
  const dueOn = nextDay(day);
  const seen = new Set<string>();
  const cards: NewCard[] = [];

  const add = (card: NewCard) => {
    const key = `${card.kind}\u0000${card.answer.trim().toLowerCase()}`;
    if (seen.has(key)) return;
    if (!card.prompt.trim() || !card.answer.trim()) return;
    seen.add(key);
    cards.push(card);
  };

  for (const fix of report.fixes.slice(0, MAX_FIX_CARDS)) {
    add({ kind: "fix", prompt: fix.said, answer: fix.better, why: fix.why, dueOn, box: 0 });
  }
  for (const phrase of report.phrases.slice(0, MAX_PHRASE_CARDS)) {
    add({ kind: "phrase", prompt: phrase.whenToUse, answer: phrase.phrase, why: "", dueOn, box: 0 });
  }
  return cards;
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Which of the three card types this box gets (plan 10.7). A build card with more
 * than twelve words becomes a choose card; null means the card is learned and is
 * never shown again.
 */
export function cardTypeFor(box: number, answer: string): CardType | null {
  if (box < 0 || box > LEARNED_BOX) throw new Error(`box must be 0 to 6, got ${box}`);
  if (box >= LEARNED_BOX) return null;
  if (box <= 1) return "choose";
  if (box <= 3) return wordCount(answer) > MAX_BUILD_WORDS ? "choose" : "build";
  return "say";
}

export interface ChooseOption {
  text: string;
  correct: boolean;
}

/**
 * The two options of a choose card: the better version and what they said, in an
 * order the caller controls. Pass Math.random in the app, a fixed function in a
 * test, so the shuffle is the same every time it is checked.
 */
export function chooseOptions(
  card: { prompt: string; answer: string },
  random: () => number = Math.random,
): ChooseOption[] {
  const options: ChooseOption[] = [
    { text: card.answer, correct: true },
    { text: card.prompt, correct: false },
  ];
  return random() < 0.5 ? options : [options[1], options[0]];
}

/** The word tiles of a build card, in the answer's order. */
export function buildTiles(answer: string): string[] {
  return answer.trim().split(/\s+/).filter(Boolean);
}

export interface DueCard {
  id: string;
  kind: CardKind;
  prompt: string;
  answer: string;
  why: string;
  box: number;
  dueOn: string | null;
}

export interface WarmupCard {
  /** Null on a phrase card made from the next room's starters: it is shown once and not saved. */
  id: string | null;
  kind: CardKind;
  prompt: string;
  answer: string;
  why: string;
  box: number;
}

/**
 * The warm up (plan 10.7): due cards, oldest first, five at most. When there are
 * fewer than five, phrase cards made from the next room's starter phrases fill
 * the set. Those are sent with a null id and are never saved, so a warm up cannot
 * quietly grow the card count.
 */
export function warmupSet(due: DueCard[], starterPhrases: string[]): WarmupCard[] {
  const oldestFirst = [...due]
    .filter((card) => card.box < LEARNED_BOX)
    .sort((a, b) => {
      const left = a.dueOn ?? "";
      const right = b.dueOn ?? "";
      if (left !== right) return left < right ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    })
    .slice(0, WARMUP_SIZE)
    .map((card) => ({ id: card.id, kind: card.kind, prompt: card.prompt, answer: card.answer, why: card.why, box: card.box }));

  const filler: WarmupCard[] = [];
  for (const phrase of starterPhrases) {
    if (oldestFirst.length + filler.length >= WARMUP_SIZE) break;
    if (!phrase.trim()) continue;
    filler.push({
      id: null,
      kind: "phrase",
      prompt: "Say this in the room ahead",
      answer: phrase,
      why: "",
      box: 0,
    });
  }
  return [...oldestFirst, ...filler];
}

/** Whether a set has enough cards to run (plan: a warm up is never fewer than five once a path exists). */
export function warmupIsFull(set: WarmupCard[]): boolean {
  return set.length >= WARMUP_SIZE;
}
