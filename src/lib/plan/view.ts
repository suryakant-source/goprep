/**
 * The Plan screen (plan 10.11).
 *
 * Free: "You have {n} free call minutes left." and what a plan adds - "150 call
 * minutes every 30 days", "a new building when you finish one", "all of CareerMonke's
 * job search" - with one button to careermonke.com/pricing.
 *
 * Member: the plan name, the end date, minutes used and left with a bar, "Your plan
 * doesn't renew by itself.", and "I've just renewed".
 *
 * "No countdowns, no crossed-out prices, no pop-ups in Speak." So this returns no
 * urgency: no days remaining, no price, nothing that counts down.
 */

export type PlanName = "weekly" | "monthly" | "quarterly" | "pilot";

export interface Entitlement {
  plan: PlanName;
  /** ISO timestamp. */
  startsAt: string;
  /** ISO timestamp. */
  endsAt: string;
  /** The allowance for thirty days. */
  secondsPer30d: number;
}

export type PlanState = "free" | "member" | "ended";

export interface PlanBar {
  usedMinutes: number;
  leftMinutes: number;
  totalMinutes: number;
  /** 0 to 1, for the bar's fill. */
  fraction: number;
}

export interface PlanView {
  state: PlanState;
  headline: string;
  lines: string[];
  bar: PlanBar | null;
  action: { label: string; href: string } | null;
  /** "I've just renewed" is only offered to a member. */
  renew: boolean;
}

const PLAN_LABEL: Record<PlanName, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  pilot: "Pilot",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "28 Jan", from a `YYYY-MM-DD`. */
export function shortDate(day: string): string {
  const [, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]}`;
}

/** Minutes left are rounded down and minutes used up, so a screen never overstates what is left. */
export function minutesLeft(seconds: number): number {
  return Math.max(0, Math.floor(seconds / 60));
}

export function minutesUsed(seconds: number): number {
  return Math.max(0, Math.ceil(seconds / 60));
}

export const PLANS_URL = "https://careermonke.com/pricing";
/** Our own offer screen: the terms, the price and the one button. */
export const OFFER_PATH = "/upgrade";
export const WHAT_A_PLAN_ADDS = [
  "150 call minutes every 30 days",
  "a new building when you finish one",
  "all of CareerMonke's job search",
];

export interface PlanFacts {
  entitlement: Entitlement | null;
  /** Call seconds used since the entitlement started, or in the month for a free user. */
  usedSeconds: number;
  /** Free minutes left, for someone with no plan. */
  freeSecondsLeft: number;
  /** Today, `YYYY-MM-DD`, in India's calendar. */
  today: string;
}

/**
 * The plan screen's content. A plan whose end date has gone by reads as ended rather
 * than as a member with nothing left, because the two need different words.
 */
export function planView(facts: PlanFacts): PlanView {
  const { entitlement } = facts;
  const endDay = entitlement ? entitlement.endsAt.slice(0, 10) : null;

  if (entitlement && endDay && endDay >= facts.today) {
    const total = minutesLeft(entitlement.secondsPer30d);
    const used = minutesUsed(facts.usedSeconds);
    const left = Math.max(0, total - used);
    return {
      state: "member",
      headline: `${PLAN_LABEL[entitlement.plan]} plan`,
      lines: [`Runs until ${shortDate(endDay)}`, "Your plan doesn't renew by itself."],
      bar: {
        usedMinutes: used,
        leftMinutes: left,
        totalMinutes: total,
        fraction: total === 0 ? 0 : Math.min(1, used / total),
      },
      action: { label: "See CareerMonke plans", href: PLANS_URL },
      renew: true,
    };
  }

  if (entitlement && endDay) {
    return {
      state: "ended",
      headline: `Your plan ended on ${shortDate(endDay)}`,
      lines: ["Your path and cards are saved."],
      bar: null,
      action: { label: "See the plan and the price", href: OFFER_PATH },
      renew: false,
    };
  }

  return {
    state: "free",
    headline: `You have ${minutesLeft(facts.freeSecondsLeft)} free call minutes left.`,
    lines: WHAT_A_PLAN_ADDS,
    bar: null,
    action: { label: "See the plan and the price", href: OFFER_PATH },
    renew: false,
  };
}
