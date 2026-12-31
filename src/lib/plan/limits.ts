import { optionalEnv } from "@/lib/env";
import type { ApiErrorCode, PlanName } from "@/shared/types";

/**
 * Every minute limit in one file (plan 11.3 and section 19).
 *
 * The numbers live here rather than in the route because support has to be able to
 * give one person more, and because a limit that appears in two places is a limit
 * that will disagree with itself. What the numbers mean is the database's job:
 * `reserve_call` checks them inside one transaction, so two tabs cannot both take
 * the last slot.
 */

/** Seconds of call time a plan carries over 30 days. */
export const PLAN_SECONDS_PER_30D: Record<PlanName, number> = {
  weekly: 2400,     // 40 minutes per 7 days
  monthly: 9000,    // 150 minutes per 30 days
  quarterly: 9000,  // 150 minutes per 30 days, rolling
  pilot: 9000,      // the pilot runs on the monthly allowance
};

/** The free taste: the placement call and about two rooms (plan O4). */
export const FREE_TOTAL_SECONDS = 720;

/** Nobody gets more than this in a day, whatever plan they are on. */
export const DAY_SECONDS = 720;

export function secondsForPlan(plan: string | null | undefined): number | null {
  if (!plan) return null;
  return PLAN_SECONDS_PER_30D[plan as PlanName] ?? null;
}

export interface CallLimits {
  freeTotalSec: number;
  daySec: number;
  allDaySec: number;
  maxActive: number;
}

function readInt(variable: string, fallback: number): number {
  const raw = optionalEnv(variable, String(fallback));
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

/** Read at the point of use, never at import time. A limit of 0 turns it off. */
export function readCallLimits(): CallLimits {
  return {
    freeTotalSec: readInt("FREE_TOTAL_SECONDS", FREE_TOTAL_SECONDS),
    daySec: readInt("MAX_VOICE_SECONDS_PER_USER_PER_DAY", DAY_SECONDS),
    allDaySec: readInt("MAX_VOICE_MINUTES_PER_DAY_ALL", 600) * 60,
    maxActive: readInt("MAX_CONCURRENT_CALLS", 5),
  };
}

/**
 * What each refusal says to the person. The code is what a screen switches on;
 * the message is what it shows, so the two are written together.
 */
export const LIMIT_MESSAGES: Record<ApiErrorCode, string> = {
  plan_minutes: "You've used your plan's call minutes. They free up as older calls pass 30 days.",
  free_used: "You've used your free call minutes. Call minutes come with a CareerMonke plan.",
  day_minutes: "You've used today's call minutes. They reset at midnight.",
  lines_busy: "All lines are busy. Try again in a minute.",
  service_paused: "Calls are paused for today. Your warm up still counts.",
  lesson_locked: "Finish the room before this one to open it.",
  consent: "Accept the notice about your voice before starting a call.",
  season_active: "You already have a building open. Finish it first.",
  old_version: "That page is out of date. Reload it and try again.",
  not_found: "We couldn't find that.",
  unauthorized: "Sign in to start a call.",
  rate_limited: "Too many requests just now. Try again in a minute.",
  invalid: "Bad request.",
};

/** The HTTP status a refusal uses, so a client can act without reading the words. */
export const LIMIT_STATUS: Record<ApiErrorCode, number> = {
  plan_minutes: 402,
  free_used: 402,
  day_minutes: 402,
  lines_busy: 429,
  service_paused: 503,
  lesson_locked: 409,
  consent: 403,
  season_active: 409,
  old_version: 409,
  not_found: 404,
  unauthorized: 401,
  rate_limited: 429,
  invalid: 400,
};

/** A code the database can return, narrowed to the ones a caller must handle. */
export function isLimitCode(value: string): value is ApiErrorCode {
  return value in LIMIT_MESSAGES;
}
