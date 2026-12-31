import { describe, expect, it } from "vitest";
import { OFFER_PATH, WHAT_A_PLAN_ADDS, minutesLeft, minutesUsed, planView, shortDate } from "@/lib/plan/view";

const today = "2026-12-30";

describe("dates and minutes", () => {
  it("writes a short date", () => {
    expect(shortDate("2027-01-28")).toBe("28 Jan");
    expect(shortDate("2026-12-01")).toBe("1 Dec");
  });

  it("rounds minutes left down and minutes used up", () => {
    expect(minutesLeft(59)).toBe(0);
    expect(minutesLeft(1500)).toBe(25);
    expect(minutesUsed(1501)).toBe(26);
    expect(minutesLeft(-10)).toBe(0);
  });
});

describe("someone with no plan", () => {
  const view = planView({ entitlement: null, usedSeconds: 0, freeSecondsLeft: 900, today });

  it("says how many free minutes are left", () => {
    expect(view.state).toBe("free");
    expect(view.headline).toBe("You have 15 free call minutes left.");
  });

  it("lists what a plan adds, in the plan's own words", () => {
    expect(view.lines).toEqual(WHAT_A_PLAN_ADDS);
    expect(view.lines).toContain("150 call minutes every 30 days");
    expect(view.lines).toContain("a new building when you finish one");
    expect(view.lines).toContain("all of CareerMonke's job search");
  });

  it("offers the one button, on our own offer screen, and no renewal line", () => {
    expect(view.action).toEqual({ label: "See the plan and the price", href: OFFER_PATH });
    expect(view.renew).toBe(false);
    expect(view.bar).toBeNull();
  });
});

describe("a member", () => {
  const view = planView({
    entitlement: {
      plan: "monthly",
      startsAt: "2026-12-20T00:00:00Z",
      endsAt: "2027-01-19T00:00:00Z",
      secondsPer30d: 9000,
    },
    usedSeconds: 1500,
    freeSecondsLeft: 0,
    today,
  });

  it("shows the plan, the end date and the renewal line", () => {
    expect(view.state).toBe("member");
    expect(view.headline).toBe("Monthly plan");
    expect(view.lines[0]).toBe("Runs until 19 Jan");
    expect(view.lines[1]).toBe("Your plan doesn't renew by itself.");
  });

  it("shows minutes used and left with a bar", () => {
    expect(view.bar).toEqual({ usedMinutes: 25, leftMinutes: 125, totalMinutes: 150, fraction: 25 / 150 });
  });

  it("offers I've just renewed", () => {
    expect(view.renew).toBe(true);
  });

  it("counts a plan that ends today as still running", () => {
    const endsToday = planView({
      entitlement: { plan: "weekly", startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-30T00:00:00Z", secondsPer30d: 3600 },
      usedSeconds: 0,
      freeSecondsLeft: 0,
      today,
    });
    expect(endsToday.state).toBe("member");
  });
});

describe("a plan that has ended", () => {
  const view = planView({
    entitlement: {
      plan: "monthly",
      startsAt: "2026-11-01T00:00:00Z",
      endsAt: "2026-12-01T00:00:00Z",
      secondsPer30d: 9000,
    },
    usedSeconds: 9000,
    freeSecondsLeft: 0,
    today,
  });

  it("says it ended and that the path is kept", () => {
    expect(view.state).toBe("ended");
    expect(view.headline).toBe("Your plan ended on 1 Dec");
    expect(view.lines).toEqual(["Your path and cards are saved."]);
    expect(view.bar).toBeNull();
    expect(view.renew).toBe(false);
  });
});

describe("the screen shows no urgency", () => {
  it("has no countdown and no price anywhere", () => {
    const view = planView({ entitlement: null, usedSeconds: 0, freeSecondsLeft: 600, today });
    const text = [view.headline, ...view.lines, view.action?.label ?? ""].join(" ");
    expect(text).not.toMatch(/₹|\d+\s*days?\s*left|only|hurry|today only/i);
  });
});
