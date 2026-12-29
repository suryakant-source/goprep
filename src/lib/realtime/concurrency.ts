import { optionalEnv } from "@/lib/env";

/**
 * The concurrency limit. The free tier allows five live sessions at once, so a
 * sixth person has to be told plainly rather than left with a call that never
 * starts. This is separate from the daily guards in costGuards.ts: those count
 * calls per day, this counts calls happening right now.
 */

export const CONCURRENCY_LIMIT_MESSAGE =
  "All practice lines are busy right now. Try again in a minute.";

export const DEFAULT_MAX_CONCURRENT_CALLS = 5;

export type ConcurrencyVerdict =
  | { allowed: true }
  | { allowed: false; status: 429; message: string };

/** A limit of 0 or less turns the check off. */
export function evaluateConcurrency(limit: number, activeCalls: number): ConcurrencyVerdict {
  if (limit <= 0) return { allowed: true };
  if (activeCalls >= limit) {
    return { allowed: false, status: 429, message: CONCURRENCY_LIMIT_MESSAGE };
  }
  return { allowed: true };
}

export function readConcurrencyLimit(): number {
  const raw = optionalEnv("MAX_CONCURRENT_CALLS", String(DEFAULT_MAX_CONCURRENT_CALLS));
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return DEFAULT_MAX_CONCURRENT_CALLS;
  return Math.floor(value);
}
