import { describe, expect, it } from "vitest";
import {
  FREE_MINUTES,
  OFFER_TERMS,
  WHAT_A_PLAN_ADDS,
  WHAT_STAYS_FREE,
  offerAction,
  perThirtyDays,
  priced,
  rupees,
  wallView,
} from "@/lib/plan/offer";
import { FREE_TOTAL_SECONDS } from "@/lib/plan/limits";

const free = (usedSeconds: number) => wallView({ usedSeconds, member: false });

describe("the free tier", () => {
  it("is the same number the call route enforces", () => {
    expect(FREE_MINUTES).toBe(Math.floor(FREE_TOTAL_SECONDS / 60));
    expect(FREE_MINUTES).toBe(12);
  });

  it("counts down in whole minutes and stops at zero", () => {
    expect(free(0).headline).toBe("12 free minutes left");
    expect(free(600).headline).toBe("2 free minutes left");
    expect(free(12 * 60).state).toBe("wall");
    expect(free(12 * 60 + 300).state).toBe("wall");
  });

  it("says nothing about money while minutes are left", () => {
    const view = free(60);
    expect(view.state).toBe("free");
    expect(view.offer).toBe(false);
  });

  it("turns the wall into a way forward, not a dead end", () => {
    const view = free(9999);
    expect(view.headline).toBe("Your 12 free minutes are done");
    expect(view.offer).toBe(true);
    expect(view.lines.join(" ")).toContain("stay free");
  });
});

describe("a member", () => {
  it("sees minutes left, not an offer", () => {
    const view = wallView({ usedSeconds: 9999, member: true, planMinutesLeft: 87 });
    expect(view.state).toBe("member");
    expect(view.headline).toBe("87 call minutes left this month");
    expect(view.offer).toBe(false);
  });

  it("hears that nothing renews by itself", () => {
    const view = wallView({ usedSeconds: 0, member: true, planMinutesLeft: 150 });
    expect(view.lines[0]).toBe("Your plan doesn't renew by itself.");
  });
});

describe("an ended plan", () => {
  const view = wallView({ usedSeconds: 0, member: false, ended: true, endDay: "2027-01-28" });

  it("says the plan ended and that the work is saved", () => {
    expect(view.state).toBe("ended");
    expect(view.headline).toBe("Your plan has ended");
    expect(view.lines[0]).toContain("saved");
    expect(view.offer).toBe(true);
  });
});

describe("the offer", () => {
  it("does not invent a price", () => {
    expect(priced()).toBe(false);
    expect(OFFER_TERMS.every((term) => term.price === null)).toBe(true);
  });

  it("asks instead of selling while a price is unknown", () => {
    const action = offerAction();
    expect(action.kind).toBe("ask");
    expect(action.label).toBe("Tell me when checkout opens");
  });

  it("sells once every term has a price", () => {
    const withPrices = OFFER_TERMS.map((term, index) => ({ ...term, price: [499, 1299][index] }));
    expect(priced(withPrices)).toBe(true);
    expect(offerAction(withPrices).kind).toBe("buy");
    expect(perThirtyDays(withPrices[1])).toBe(Math.round(1299 / 3));
  });

  it("writes rupees the way a person reads them", () => {
    expect(rupees(499)).toBe("₹499");
    expect(rupees(1499)).toBe("₹1,499");
  });

  it("lists the same plan lines the plan screen lists", () => {
    expect(WHAT_A_PLAN_ADDS[0]).toBe("150 call minutes every 30 days");
    expect(WHAT_STAYS_FREE.length).toBeGreaterThan(0);
  });
});
