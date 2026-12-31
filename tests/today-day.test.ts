import { describe, expect, it } from "vitest";
import { dayCounts, dayView, primaryAction, stepsFor, targetMet, type DayFacts } from "@/lib/today/day";

const base: DayFacts = {
  target: "full",
  warmupDone: false,
  callDone: false,
  fixesDone: false,
  fixesAvailable: 0,
  nextRoom: { title: "Explain a Delay", persona: "Priya", minutes: 4 },
};

describe("the target (5.2)", () => {
  it("light needs the call alone", () => {
    expect(stepsFor("light")).toEqual(["call"]);
    expect(targetMet({ ...base, target: "light", callDone: true })).toBe(true);
    expect(targetMet({ ...base, target: "light", warmupDone: true })).toBe(false);
  });

  it("full needs the warm up, the call and Fix it", () => {
    expect(stepsFor("full")).toEqual(["warmup", "call", "fixes"]);
    expect(targetMet({ ...base, callDone: true })).toBe(false);
    expect(targetMet({ ...base, callDone: true, warmupDone: true })).toBe(false);
    expect(targetMet({ ...base, callDone: true, warmupDone: true, fixesDone: true })).toBe(true);
  });
});

describe("a day counts (5.3)", () => {
  it("after a scored call or a finished warm up", () => {
    expect(dayCounts({ callDone: true, warmupDone: false })).toBe(true);
    expect(dayCounts({ callDone: false, warmupDone: true })).toBe(true);
  });

  it("not after Fix it alone", () => {
    expect(dayCounts({ callDone: false, warmupDone: false })).toBe(false);
  });
});

describe("the three rows (10.3)", () => {
  it("starts with the warm up open and Fix it waiting on the call", () => {
    const view = dayView(base);
    expect(view.steps.map((step) => step.state)).toEqual(["open", "open", "waiting"]);
    expect(view.done).toBe(0);
    expect(view.of).toBe(3);
    expect(view.next).toEqual({ name: "warmup", label: "Start warm up" });
  });

  it("names the next room on the call row", () => {
    expect(dayView(base).steps[1].detail).toBe("Explain a Delay, with Priya · 4 min");
  });

  it("moves the button to the call once the warm up is done", () => {
    const view = dayView({ ...base, warmupDone: true });
    expect(view.next).toEqual({ name: "call", label: "Start call" });
    expect(view.done).toBe(1);
  });

  it("opens Fix it only after the call, and offers it once the warm up is done", () => {
    expect(dayView({ ...base, callDone: true, fixesAvailable: 3 }).steps[2].state).toBe("open");
    // The steps are not locked, but the button still walks them in order.
    expect(dayView({ ...base, callDone: true, fixesAvailable: 3 }).next).toEqual({
      name: "warmup",
      label: "Start warm up",
    });
    expect(dayView({ ...base, warmupDone: true, callDone: true, fixesAvailable: 3 }).next).toEqual({
      name: "fixes",
      label: "Fix 3 things",
    });
  });

  it("waits while the report is being written", () => {
    const view = dayView({ ...base, callDone: true, reportPending: true });
    expect(view.steps[2].state).toBe("waiting");
    expect(view.steps[2].detail).toBe("We are writing your report");
  });

  it("offers Try again when the report failed", () => {
    const view = dayView({ ...base, callDone: true, reportFailed: true });
    expect(view.steps[2].state).toBe("open");
    expect(view.steps[2].detail).toBe("Your report didn't finish");
  });

  it("marks Fix it done with Nothing to fix today when there is nothing to fix", () => {
    const view = dayView({ ...base, callDone: true, fixesAvailable: 0 });
    expect(view.steps[2].state).toBe("done");
    expect(view.steps[2].detail).toBe("Nothing to fix today.");
  });

  it("says the next floor is being built instead of naming a room", () => {
    const view = dayView({ ...base, nextFloorBuilding: true });
    expect(view.steps[1].detail).toBe("Your next floor is being built. Try a free scene for now.");
  });

  it("locks the call row when there are no minutes left, and leaves the warm up working", () => {
    const view = dayView({ ...base, noCallMinutes: true });
    expect(view.steps[1].state).toBe("locked");
    expect(view.steps[0].state).toBe("open");
  });

  it("locks the call row when the plan has ended", () => {
    expect(dayView({ ...base, planEnded: true }).steps[1].state).toBe("locked");
  });
});

describe("the day complete", () => {
  it("has no next step once the target is met", () => {
    const view = dayView({ ...base, warmupDone: true, callDone: true, fixesDone: true });
    expect(view.met).toBe(true);
    expect(view.next).toBeNull();
    expect(view.done).toBe(3);
  });

  it("counts only the steps the target asks for", () => {
    const view = dayView({ ...base, target: "light", warmupDone: true });
    expect(view.of).toBe(1);
    expect(view.done).toBe(0);
  });
});

describe("primaryAction", () => {
  it("offers the placement call before anything else", () => {
    expect(primaryAction(dayView(base), { ...base, notPlaced: true })).toBe("Start your first call");
  });

  it("is the next open step", () => {
    expect(primaryAction(dayView(base), base)).toBe("Start warm up");
  });

  it("is gone once the target is met", () => {
    const facts = { ...base, warmupDone: true, callDone: true, fixesDone: true };
    expect(primaryAction(dayView(facts), facts)).toBeNull();
  });
});
