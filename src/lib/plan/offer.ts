import { FREE_TOTAL_SECONDS, PLAN_SECONDS_PER_30D } from "@/lib/plan/limits";
import { minutesLeft } from "@/lib/plan/view";

/**
 * The offer (what is free, what a plan costs, where the wall sits).
 *
 * One file, because this is the money path and a price that appears in two places
 * is a price that will disagree with itself. The numbers come from `limits.ts`,
 * which the call route also enforces, so the screen and the refusal can never say
 * different things.
 *
 * Two rules from the owner:
 * - The free minutes are the try. Nobody is asked to pay before they have made a
 *   real call and read its report.
 * - No countdowns, no crossed-out prices, no wheel. A price screen that has to
 *   hurry somebody is a price screen that is not sure of its price.
 */

/** What the free tier is worth, in whole minutes. */
export const FREE_MINUTES = Math.floor(FREE_TOTAL_SECONDS / 60);

export type TermId = "monthly" | "quarterly";

export interface Term {
  id: TermId;
  name: string;
  /** What the term runs for, in the words a person reads. */
  length: string;
  /** Call minutes the term carries every 30 days, from the plan's allowance. */
  minutes: number;
  /**
   * The rupee price for the whole term, or null until the owner sets it. A null
   * price is never rendered as a number and never guessed: the button becomes a
   * request to be told, and nothing is charged.
   */
  price: number | null;
}

export const OFFER_TERMS: Term[] = [
  { id: "monthly", name: "Monthly", length: "every 30 days", minutes: Math.floor(PLAN_SECONDS_PER_30D.monthly / 60), price: null },
  {
    id: "quarterly",
    name: "Three months",
    length: "90 days, minutes rolling",
    minutes: Math.floor(PLAN_SECONDS_PER_30D.quarterly / 60),
    price: null,
  },
];

/** Whether a price is known for every term. Until it is, the screen asks instead of selling. */
export function priced(terms: Term[] = OFFER_TERMS): boolean {
  return terms.every((term) => term.price !== null && term.price > 0);
}

/** What a plan adds, in the product's own words. Kept here so the plan screen and the wall agree. */
export const WHAT_A_PLAN_ADDS = [
  "150 call minutes every 30 days",
  "a new building when you finish one",
  "all of CareerMonke's job search",
];

/** What stays free after the minutes are gone: the reason the wall is not a dead end. */
export const WHAT_STAYS_FREE = [
  "Warm ups and Fix it cards",
  "Phrases, your path and your reports",
  "The 60-second room, as often as you like",
];

export type WallState = "free" | "wall" | "member" | "ended";

export interface WallFacts {
  /** Call seconds used since the account was created. */
  usedSeconds: number;
  /** True when an entitlement covers today. */
  member: boolean;
  /** True when an entitlement exists but its end date has gone by. */
  ended?: boolean;
  /** Call minutes left on a member's allowance, when one is known. */
  planMinutesLeft?: number | null;
  /** The plan's end date as `YYYY-MM-DD`, for the ended state's words. */
  endDay?: string | null;
}

export interface WallView {
  state: WallState;
  /** The one line at the top. */
  headline: string;
  /** Supporting lines, in reading order. */
  lines: string[];
  /** True when the screen shows the offer and its button. */
  offer: boolean;
}

/**
 * What the wall says to this person, from their own numbers. The wall is a state
 * of the account, not a pop-up: it is the same answer on Today, on Plan and on the
 * screen the offer lives on, so a person never sees two versions of it.
 */
export function wallView(facts: WallFacts): WallView {
  if (facts.member) {
    const left = facts.planMinutesLeft;
    return {
      state: "member",
      headline: left === null || left === undefined ? "Your plan is running" : `${left} call minutes left this month`,
      lines: ["Your plan doesn't renew by itself.", "Warm ups, phrases and reports stay open whatever happens to your minutes."],
      offer: false,
    };
  }

  if (facts.ended) {
    return {
      state: "ended",
      headline: "Your plan has ended",
      lines: ["Your path, your cards and your reports are saved.", ...WHAT_STAYS_FREE.slice(0, 2)],
      offer: true,
    };
  }

  const left = Math.max(0, FREE_MINUTES - minutesLeft(facts.usedSeconds));
  if (left > 0) {
    return {
      state: "free",
      headline: `${left} free minute${left === 1 ? "" : "s"} left`,
      lines: [`You start with ${FREE_MINUTES} minutes. No card, nothing to cancel.`],
      offer: false,
    };
  }

  return {
    state: "wall",
    headline: `Your ${FREE_MINUTES} free minutes are done`,
    lines: [
      "The calls you made and the report they produced are yours to keep.",
      "Warm ups, phrases and your path stay free.",
    ],
    offer: true,
  };
}

/** The one button on the offer screen: sell when a price is known, ask when it is not. */
export function offerAction(terms: Term[] = OFFER_TERMS): { label: string; kind: "ask" | "buy"; term: Term } {
  const term = terms[0];
  if (priced(terms)) return { label: `Get ${term.name.toLowerCase()}`, kind: "buy", term };
  return { label: "Tell me when checkout opens", kind: "ask", term };
}

/** "₹499" or "₹1,499", from a whole number of rupees. */
export function rupees(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** What a term costs per 30 days, so two terms can be compared without arithmetic. */
export function perThirtyDays(term: Term): number | null {
  if (term.price === null) return null;
  const months = term.id === "quarterly" ? 3 : 1;
  return Math.round(term.price / months);
}
