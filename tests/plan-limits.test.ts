import { describe, expect, it } from "vitest";
import {
  isLimitCode,
  LIMIT_MESSAGES,
  LIMIT_STATUS,
  PLAN_SECONDS_PER_30D,
  secondsForPlan,
} from "@/lib/plan/limits";

describe("plan minutes", () => {
  it("gives weekly forty minutes and monthly or quarterly a hundred and fifty", () => {
    expect(secondsForPlan("weekly")).toBe(2400);
    expect(secondsForPlan("monthly")).toBe(9000);
    expect(secondsForPlan("quarterly")).toBe(9000);
  });

  it("has no number for a plan it does not know, and none for free", () => {
    expect(secondsForPlan(null)).toBeNull();
    expect(secondsForPlan("yearly")).toBeNull();
  });

  it("keeps a number for every plan name the database allows", () => {
    for (const plan of ["weekly", "monthly", "quarterly", "pilot"] as const) {
      expect(PLAN_SECONDS_PER_30D[plan]).toBeGreaterThan(0);
    }
  });
});

describe("refusals", () => {
  it("has words and a status for every code", () => {
    for (const code of ["plan_minutes", "free_used", "day_minutes", "lines_busy", "service_paused", "lesson_locked", "consent"] as const) {
      expect(LIMIT_MESSAGES[code].length).toBeGreaterThan(0);
      expect(LIMIT_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
  });

  it("tells a paid minute limit apart from the free one", () => {
    expect(LIMIT_STATUS.plan_minutes).toBe(402);
    expect(LIMIT_STATUS.free_used).toBe(402);
    expect(LIMIT_MESSAGES.plan_minutes).not.toBe(LIMIT_MESSAGES.free_used);
  });

  it("recognises only the codes it knows", () => {
    expect(isLimitCode("free_used")).toBe(true);
    expect(isLimitCode("something_else")).toBe(false);
  });
});
