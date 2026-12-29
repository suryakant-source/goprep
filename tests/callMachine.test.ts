import { describe, expect, it } from "vitest";
import {
  callReducer,
  hardStopAtSeconds,
  INITIAL_CALL,
  wrapUpAtSeconds,
  type CallEvent,
  type CallSnapshot,
} from "@/lib/realtime/callMachine";

function run(events: CallEvent[]): CallSnapshot {
  return events.reduce(callReducer, INITIAL_CALL);
}

const toLive: CallEvent[] = [
  { type: "START" },
  { type: "MIC_GRANTED" },
  { type: "CONNECTED" },
];

describe("the happy path", () => {
  it("walks idle to live", () => {
    expect(run(toLive).state).toBe("live");
  });

  it("moves to wrapping_up when the wrap-up is due, and saves on the hard stop", () => {
    const wrapping = run([...toLive, { type: "WRAP_UP_DUE" }]);
    expect(wrapping.state).toBe("wrapping_up");
    const saved = run([...toLive, { type: "WRAP_UP_DUE" }, { type: "HARD_STOP" }]);
    expect(saved.state).toBe("saving");
    expect(saved.endedBy).toBe("timer");
    expect(saved.keepTranscript).toBe(true);
  });

  it("saves when the user taps End, live or wrapping up", () => {
    const fromLive = run([...toLive, { type: "END_TAPPED" }]);
    expect(fromLive.state).toBe("saving");
    expect(fromLive.endedBy).toBe("user");
    const fromWrapping = run([...toLive, { type: "WRAP_UP_DUE" }, { type: "END_TAPPED" }]);
    expect(fromWrapping.endedBy).toBe("user");
  });

  it("finishes when the save returns", () => {
    expect(run([...toLive, { type: "END_TAPPED" }, { type: "SAVED" }]).state).toBe("done");
  });

  it("timings are 30 seconds either side of the scene length", () => {
    expect(wrapUpAtSeconds(4)).toBe(210);
    expect(hardStopAtSeconds(4)).toBe(270);
  });
});

describe("microphone and connection failures", () => {
  it("reports a refused microphone as an error and starts nothing", () => {
    const state = run([{ type: "START" }, { type: "MIC_DENIED" }]);
    expect(state.state).toBe("error");
    expect(state.endedBy).toBe("error");
  });

  it("ignores events that arrive in the wrong order", () => {
    expect(run([{ type: "CONNECTED" }]).state).toBe("idle");
    expect(run([{ type: "END_TAPPED" }]).state).toBe("idle");
    expect(run([...toLive, { type: "START" }]).state).toBe("live");
  });

  it("keeps the transcript when the connection drops mid-sentence", () => {
    const lost = run([...toLive, { type: "CONNECTION_LOST" }]);
    expect(lost.state).toBe("connection_lost");
    expect(lost.keepTranscript).toBe(true);
  });

  it("lets the user resume after a drop", () => {
    const resumed = run([...toLive, { type: "CONNECTION_LOST" }, { type: "RESUME_TAPPED" }]);
    expect(resumed.state).toBe("connecting");
    expect(resumed.keepTranscript).toBe(true);
  });

  it("saves what was said when the user gives up on a dropped call", () => {
    const saved = run([...toLive, { type: "CONNECTION_LOST" }, { type: "END_TAPPED" }]);
    expect(saved.state).toBe("saving");
    expect(saved.keepTranscript).toBe(true);
  });

  it("a drop before the call starts is not a lost practice", () => {
    const state = run([{ type: "START" }, { type: "CONNECTION_LOST" }]);
    expect(state.state).toBe("requesting_mic");
    expect(state.keepTranscript).toBe(false);
  });

  it("a failure during saving does not throw away the save that is in flight", () => {
    const saving = run([...toLive, { type: "END_TAPPED" }]);
    expect(callReducer(saving, { type: "FAILED" })).toBe(saving);
  });
});
