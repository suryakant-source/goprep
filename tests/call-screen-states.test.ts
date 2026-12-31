import { describe, expect, it } from "vitest";
import {
  MIN_SCORED_SECONDS,
  WRITING_STEPS,
  callStateView,
  endConfirm,
  hintPhrases,
  type CallScreenState,
} from "@/lib/call/screenStates";

const facts = { dayMinutes: 12, planMinutes: 150, nextRoomFitsOn: "2027-01-28" };

describe("the states that stop a call each offer a way out", () => {
  const states: CallScreenState[] = [
    "microphone_blocked",
    "no_microphone",
    "lines_busy",
    "day_minutes_used",
    "plan_minutes_used",
    "service_paused",
    "connection_lost",
    "saving_failed",
    "in_app_browser",
  ];

  it("every one of them has at least one action", () => {
    for (const state of states) {
      expect(callStateView(state, facts).actions.length).toBeGreaterThan(0);
    }
  });

  it("uses the plan's own words for the ones the plan spells out", () => {
    expect(callStateView("microphone_blocked", facts).title).toBe("Your browser is blocking the microphone.");
    expect(callStateView("no_microphone", facts).title).toBe("We can't find a microphone on this device.");
    expect(callStateView("lines_busy", facts).title).toBe("All lines are busy. Try again in a minute.");
    expect(callStateView("service_paused", facts).title).toBe("Calls are paused for today.");
    expect(callStateView("service_paused", facts).lines).toEqual(["Your warm up still counts."]);
    expect(callStateView("connection_lost", facts).title).toBe("We lost the line.");
    expect(callStateView("connection_lost", facts).lines).toEqual(["What you said is saved."]);
    expect(callStateView("saving_failed", facts).title).toBe("Saving failed.");
    expect(callStateView("cannot_hear", facts).title).toBe("We can't hear you.");
  });

  it("says the day's minutes with the number that was used", () => {
    expect(callStateView("day_minutes_used", facts).title).toBe("You've used today's 12 call minutes.");
    expect(callStateView("day_minutes_used", facts).lines).toEqual(["They reset at midnight."]);
  });

  it("says the plan's minutes and when the next room fits", () => {
    const view = callStateView("plan_minutes_used", facts);
    expect(view.title).toBe("You've used your 150 call minutes.");
    expect(view.lines).toEqual([
      "They free up as older calls pass 30 days.",
      "Your next room fits on 28 Jan.",
    ]);
  });

  it("offers the warm up whenever the call cannot happen", () => {
    for (const state of ["lines_busy", "day_minutes_used", "plan_minutes_used", "service_paused"] as const) {
      expect(callStateView(state, facts).actions.some((action) => action.kind === "warmup")).toBe(true);
    }
  });

  it("lets a lost line reconnect or finish, and never lose the transcript", () => {
    const actions = callStateView("connection_lost", facts).actions.map((action) => action.kind);
    expect(actions).toEqual(["reconnect", "finish"]);
  });
});

describe("the ordinary states", () => {
  it("before the call says where to sit and offers Start call", () => {
    const view = callStateView("before", facts);
    expect(view.lines).toEqual(["Find a quiet place. Headphones help."]);
    expect(view.actions).toEqual([{ label: "Start call", kind: "start" }]);
  });

  it("while writing, the three steps are the plan's three words", () => {
    expect(WRITING_STEPS).toEqual(["Saving", "Reading", "Scoring"]);
    expect(callStateView("writing", facts).title).toBe("Writing your report");
  });
});

describe("ending early", () => {
  it("asks once under a minute", () => {
    const confirm = endConfirm(30);
    expect(confirm?.question).toBe("End now? Calls under a minute aren't scored.");
    expect(confirm?.actions.map((action) => action.label)).toEqual(["Keep talking", "End call"]);
  });

  it("does not ask at or after a minute", () => {
    expect(endConfirm(MIN_SCORED_SECONDS)).toBeNull();
    expect(endConfirm(120)).toBeNull();
  });
});

describe("hint phrases", () => {
  const goals = [
    { starterPhrases: ["Yesterday I...", "I worked on...", "Third"] },
    { starterPhrases: ["Today I will...", "Next I am..."] },
    { starterPhrases: ["Can I check...", "Who should I..."] },
  ];

  it("shows two phrases for the first goal, then moves on at each tap", () => {
    expect(hintPhrases(goals, 0)).toEqual(["Yesterday I...", "I worked on..."]);
    expect(hintPhrases(goals, 1)).toEqual(["Today I will...", "Next I am..."]);
    expect(hintPhrases(goals, 2)).toEqual(["Can I check...", "Who should I..."]);
  });

  it("stays on the last goal rather than going blank", () => {
    expect(hintPhrases(goals, 9)).toEqual(["Can I check...", "Who should I..."]);
  });

  it("has nothing to show without goals", () => {
    expect(hintPhrases([], 0)).toEqual([]);
  });
});
