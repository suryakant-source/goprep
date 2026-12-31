import { describe, expect, it } from "vitest";
import { LiveTranscript } from "@/lib/realtime/liveTranscript";

const start = (id: string, source: "user" | "model") => ({
  event_type: "output.transcript.start",
  transcript_id: id,
  source,
});
const delta = (id: string, text: string, kind: "interim" | "final" = "final") => ({
  event_type: "output.transcript.delta",
  transcript_id: id,
  text,
  transcription_type: kind,
});
const stop = (id: string) => ({ event_type: "output.transcript.stop", transcript_id: id });

describe("live transcript", () => {
  it("keeps a final delta", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I worked on the login page"));
    t.handle(stop("tr_0"));

    expect(t.toTranscript()).toEqual([
      { itemId: "tr_0", speaker: "user", text: "I worked on the login page", order: 0 },
    ]);
  });

  it("replaces an interim guess with the next interim", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I work", "interim"));
    t.handle(delta("tr_0", "I worked on", "interim"));
    t.handle(delta("tr_0", "I worked on the login page", "final"));
    t.handle(stop("tr_0"));

    expect(t.toTranscript()[0].text).toBe("I worked on the login page");
  });

  it("clears an interim guess when an empty interim arrives", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I work", "interim"));
    t.handle(delta("tr_0", "", "interim"));
    t.handle(delta("tr_0", "Sorry, I worked on the login page", "final"));
    t.handle(stop("tr_0"));

    expect(t.toTranscript()[0].text).toBe("Sorry, I worked on the login page");
  });

  it("adds several final deltas to one line", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "model"));
    t.handle(delta("tr_0", "Tell me about "));
    t.handle(delta("tr_0", "your last project."));
    t.handle(stop("tr_0"));

    expect(t.toTranscript()[0].text).toBe("Tell me about your last project.");
  });

  it("keeps the guess when a line closes with only an interim", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I think the deploy", "interim"));
    t.handle(stop("tr_0"));

    expect(t.toTranscript()[0].text).toBe("I think the deploy");
  });

  it("ignores events for an id it never saw start", () => {
    const t = new LiveTranscript();
    t.handle(delta("tr_9", "orphan text"));
    t.handle(stop("tr_9"));

    expect(t.toTranscript()).toHaveLength(0);
    expect(t.seen["output.transcript.delta"]).toBe(1);
  });

  it("joins two lines by the same speaker into one turn", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I led the migration."));
    t.handle(stop("tr_0"));
    t.handle(start("tr_1", "user"));
    t.handle(delta("tr_1", "It took two weeks."));
    t.handle(stop("tr_1"));
    t.handle(start("tr_2", "model"));
    t.handle(delta("tr_2", "What went wrong?"));
    t.handle(stop("tr_2"));

    const turns = t.toTranscript();
    expect(turns.map((turn) => turn.speaker)).toEqual(["user", "ai"]);
    expect(turns[0].text).toBe("I led the migration. It took two weeks.");
    expect(turns.map((turn) => turn.order)).toEqual([0, 1]);
  });

  it("counts every event type it sees, so a changed API is visible", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "hello"));
    t.handle(stop("tr_0"));
    t.handle({ event_type: "usage_update" });
    t.handle({});

    expect(t.seen).toMatchObject({
      "output.transcript.start": 1,
      "output.transcript.delta": 1,
      "output.transcript.stop": 1,
      usage_update: 1,
      unknown: 1,
    });
    expect(t.eventCount).toBe(5);
  });

  it("shows interim words in a caption before the line closes", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I am work", "interim"));

    expect(t.captions()).toEqual([{ id: "tr_0", speaker: "user", text: "I am work", interim: "I am work" }]);
  });

  it("keeps the settled words apart from the ones still being heard", () => {
    const t = new LiveTranscript();
    t.handle(start("tr_0", "user"));
    t.handle(delta("tr_0", "I am working", "final"));
    t.handle(delta("tr_0", " on it", "interim"));

    expect(t.captions()).toEqual([
      { id: "tr_0", speaker: "user", text: "I am working on it", interim: "on it" },
    ]);
  });
});
