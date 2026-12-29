import { describe, expect, it } from "vitest";
import { TranscriptAssembler, type RealtimeServerEvent } from "@/lib/realtime/transcript";

function added(id: string, role: "user" | "assistant", type = "message"): RealtimeServerEvent {
  return { type: "conversation.item.added", item: { id, type, role } };
}

function userDelta(itemId: string, delta: string): RealtimeServerEvent {
  return { type: "conversation.item.input_audio_transcription.delta", item_id: itemId, delta };
}

function userFinal(itemId: string, transcript: string): RealtimeServerEvent {
  return { type: "conversation.item.input_audio_transcription.completed", item_id: itemId, transcript };
}

function userFailed(itemId: string): RealtimeServerEvent {
  return { type: "conversation.item.input_audio_transcription.failed", item_id: itemId };
}

function aiDelta(itemId: string, delta: string): RealtimeServerEvent {
  return { type: "response.output_audio_transcript.delta", item_id: itemId, delta };
}

function aiFinal(itemId: string, transcript: string): RealtimeServerEvent {
  return { type: "response.output_audio_transcript.done", item_id: itemId, transcript };
}

function feed(assembler: TranscriptAssembler, events: RealtimeServerEvent[]) {
  for (const event of events) assembler.handleEvent(event);
}

describe("transcript order", () => {
  it("records turns in arrival order with 0-based positions", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [
      added("item_1", "user"),
      userFinal("item_1", "hello"),
      added("item_2", "assistant"),
      aiFinal("item_2", "hi there"),
    ]);

    expect(assembler.toTranscript()).toEqual([
      { itemId: "item_1", speaker: "user", text: "hello", order: 0 },
      { itemId: "item_2", speaker: "ai", text: "hi there", order: 1 },
    ]);
  });

  it("keeps a user turn in its position when its transcript arrives after the AI's reply", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [
      added("item_1", "user"),
      added("item_2", "assistant"),
      aiFinal("item_2", "Good morning."),
      userFinal("item_1", "Good morning, sir."),
    ]);

    const turns = assembler.toTranscript();
    expect(turns.map((turn) => turn.itemId)).toEqual(["item_1", "item_2"]);
    expect(turns[0]).toEqual({
      itemId: "item_1",
      speaker: "user",
      text: "Good morning, sir.",
      order: 0,
    });
  });

  it("appends a turn at the end when conversation.item.added was missed", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "assistant"), aiFinal("item_1", "Hello."), userFinal("item_9", "Hi.")]);

    const turns = assembler.toTranscript();
    expect(turns).toHaveLength(2);
    expect(turns[1]).toEqual({ itemId: "item_9", speaker: "user", text: "Hi.", order: 1 });
  });

  it("does not record the same item twice", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "user"), added("item_1", "user"), userFinal("item_1", "hello")]);
    expect(assembler.toTranscript()).toHaveLength(1);
  });

  it("skips items with no final text", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "user")]);
    expect(assembler.toTranscript()).toEqual([]);
  });

  it("does not record an item that is not a message", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "assistant", "function_call")]);
    expect(assembler.itemOrder).toEqual([]);
  });
});

describe("transcription results", () => {
  it("marks a failed transcription", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "user"), userFailed("item_1")]);
    expect(assembler.toTranscript()).toEqual([
      { itemId: "item_1", speaker: "user", text: "[could not transcribe]", order: 0 },
    ]);
  });

  it("builds a live caption from deltas and replaces it with the final text", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "user"), userDelta("item_1", "hel"), userDelta("item_1", "lo")]);
    expect(assembler.caption("item_1")).toBe("hello");

    feed(assembler, [userFinal("item_1", "hello there")]);
    expect(assembler.caption("item_1")).toBe("hello there");
    expect(assembler.toTranscript()[0].text).toBe("hello there");
  });

  it("builds the AI caption from its own deltas", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [added("item_1", "assistant"), aiDelta("item_1", "Morning")]);
    expect(assembler.caption("item_1")).toBe("Morning");
  });

  it("falls back to the caption text when the final event carries no transcript", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [
      added("item_1", "user"),
      userDelta("item_1", "I am here"),
      { type: "conversation.item.input_audio_transcription.completed", item_id: "item_1" },
    ]);
    expect(assembler.toTranscript()[0].text).toBe("I am here");
  });
});

describe("speaking time", () => {
  it("sums the time between speech_started and speech_stopped", () => {
    let clock = 1_000;
    const assembler = new TranscriptAssembler(() => clock);

    assembler.handleEvent({ type: "input_audio_buffer.speech_started" });
    clock += 1_500;
    assembler.handleEvent({ type: "input_audio_buffer.speech_stopped" });

    clock += 4_000; // silence is not speaking time
    assembler.handleEvent({ type: "input_audio_buffer.speech_started" });
    clock += 500;
    assembler.handleEvent({ type: "input_audio_buffer.speech_stopped" });

    expect(assembler.userSpeakingMs).toBe(2_000);
  });

  it("ignores a stop with no matching start", () => {
    const assembler = new TranscriptAssembler(() => 5_000);
    assembler.handleEvent({ type: "input_audio_buffer.speech_stopped" });
    expect(assembler.userSpeakingMs).toBe(0);
  });
});

describe("unknown events", () => {
  it("ignores event types outside the table", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [
      added("item_1", "user"),
      userFinal("item_1", "hello"),
      { type: "response.output_item.added" },
      { type: "session.created" },
      { type: "some.future.event", item_id: "item_1", transcript: "ignored" },
    ]);
    expect(assembler.toTranscript()).toHaveLength(1);
    expect(assembler.toTranscript()[0].text).toBe("hello");
  });

  it("survives an error event without dropping the transcript so far", () => {
    const assembler = new TranscriptAssembler();
    feed(assembler, [
      added("item_1", "user"),
      userFinal("item_1", "hello"),
      { type: "error", error: { type: "invalid_request_error", message: "boom" } },
    ]);
    expect(assembler.toTranscript()).toHaveLength(1);
  });
});

describe("Gemini serverContent turns", () => {
  it("records the user and the coach from one turn", () => {
    const assembler = new TranscriptAssembler();
    assembler.handleEvent({ type: "serverContent", inputTranscription: { text: "Hello, I am Suryakant", finished: true } });
    assembler.handleEvent({ type: "serverContent", outputTranscription: { text: "Thanks for coming in.", finished: true } });
    assembler.handleEvent({ type: "serverContent", turnComplete: true });

    const turns = assembler.toTranscript();
    expect(turns).toHaveLength(2);
    expect(turns[0]).toMatchObject({ speaker: "user", text: "Hello, I am Suryakant" });
    expect(turns[1]).toMatchObject({ speaker: "ai", text: "Thanks for coming in." });
  });

  it("joins chunks inside one turn and starts a new turn after turnComplete", () => {
    const assembler = new TranscriptAssembler();
    assembler.handleEvent({ type: "serverContent", inputTranscription: { text: "I finished", finished: false } });
    assembler.handleEvent({ type: "serverContent", inputTranscription: { text: "the login page", finished: true } });
    assembler.handleEvent({ type: "serverContent", turnComplete: true });
    assembler.handleEvent({ type: "serverContent", inputTranscription: { text: "Today I will test it", finished: true } });

    const turns = assembler.toTranscript();
    expect(turns.map((turn) => turn.text)).toEqual(["I finished the login page", "Today I will test it"]);
  });

  it("ignores an empty transcription rather than creating a blank turn", () => {
    const assembler = new TranscriptAssembler();
    assembler.handleEvent({ type: "serverContent", inputTranscription: { text: "   ", finished: true } });
    expect(assembler.toTranscript()).toHaveLength(0);
  });
});
