import { optionalEnv } from "@/lib/env";

/**
 * The two cost guards from plan 8.1 steps 3 and 4.
 *
 * Both are our own limits, not OpenAI's: with sign-in open to any Google
 * account they are what stops one person, or everyone together, running up the
 * API bill. Both numbers come from the environment so the owner can raise,
 * lower or turn them off (0) without a code change.
 *
 * Pure: the counts are passed in, so the guard is testable without a database.
 * The route handler counts rows and calls this.
 */

export const PER_USER_LIMIT_MESSAGE = "You've reached today's practice limit. Try again tomorrow.";
export const OVERALL_LIMIT_MESSAGE = "Practice calls are paused for today. Try again tomorrow.";

export interface CostLimits {
  perUser: number;
  allUsers: number;
}

export interface CostCounts {
  userCallsToday: number;
  allCallsToday: number;
}

export type CostVerdict =
  | { allowed: true }
  | { allowed: false; status: 429 | 503; message: string };

export const DEFAULT_LIMITS: CostLimits = { perUser: 20, allUsers: 200 };

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Start of today in Asia/Kolkata, as an instant. Kolkata has no daylight
 * saving, so a fixed 5:30 offset is exact rather than an approximation.
 */
export function startOfTodayIst(now: Date): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const midnightIstMs = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  return new Date(midnightIstMs - IST_OFFSET_MS);
}

/** A limit of 0 turns that guard off. The per-person guard is checked first. */
export function evaluateCostGuards(limits: CostLimits, counts: CostCounts): CostVerdict {
  if (limits.perUser > 0 && counts.userCallsToday >= limits.perUser) {
    return { allowed: false, status: 429, message: PER_USER_LIMIT_MESSAGE };
  }
  if (limits.allUsers > 0 && counts.allCallsToday >= limits.allUsers) {
    return { allowed: false, status: 503, message: OVERALL_LIMIT_MESSAGE };
  }
  return { allowed: true };
}

function readLimit(variable: string, fallback: number): number {
  const raw = optionalEnv(variable, String(fallback));
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

/** Read at the point of use, never at import time. */
export function readCostLimits(): CostLimits {
  return {
    perUser: readLimit("MAX_CALLS_PER_USER_PER_DAY", DEFAULT_LIMITS.perUser),
    allUsers: readLimit("MAX_CALLS_PER_DAY_ALL_USERS", DEFAULT_LIMITS.allUsers),
  };
}
