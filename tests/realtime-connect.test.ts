import { describe, expect, it, vi } from "vitest";
import { endSession, pumpEvents, type ClosableSession } from "@/lib/realtime/connect";

function fakeSource(events: unknown[], options: { throws?: boolean } = {}) {
  const detach = vi.fn();
  return {
    detach,
    source: {
      detach,
      async *receive() {
        for (const event of events) yield event;
        if (options.throws) throw new Error("socket closed");
      },
    },
  };
}

function fakeStream() {
  const stop = vi.fn();
  return { stream: { getTracks: () => [{ stop }] }, stop };
}

describe("pumpEvents", () => {
  it("hands every server event to the callback", async () => {
    const { source } = fakeSource([
      { event_type: "output.transcript.start", transcript_id: "tr_0" },
      { event_type: "output.transcript.delta", transcript_id: "tr_0", text: "hello" },
    ]);
    const seen: string[] = [];
    const onClosed = vi.fn();

    const reason = await pumpEvents(
      source,
      (event) => seen.push(String(event.event_type)),
      onClosed,
    );

    expect(seen).toEqual(["output.transcript.start", "output.transcript.delta"]);
    expect(reason).toBe("lost");
    expect(onClosed).toHaveBeenCalledWith("lost");
  });

  it("reports completed when the interaction ends", async () => {
    const { source } = fakeSource([{ event_type: "interaction.completed" }]);
    const onClosed = vi.fn();

    const reason = await pumpEvents(source, () => {}, onClosed);

    expect(reason).toBe("completed");
    expect(onClosed).toHaveBeenCalledWith("completed");
  });

  it("detaches and asks for a reconnect when the server says so", async () => {
    const { source, detach } = fakeSource([{ event_type: "interaction.requires_reconnection" }]);

    const reason = await pumpEvents(source, () => {}, () => {});

    expect(reason).toBe("reconnect");
    expect(detach).toHaveBeenCalledTimes(1);
  });

  it("gives lost when receive() throws", async () => {
    const { source } = fakeSource([{ event_type: "output.transcript.start" }], { throws: true });
    const onClosed = vi.fn();

    const reason = await pumpEvents(source, () => {}, onClosed);

    expect(reason).toBe("lost");
    expect(onClosed).toHaveBeenCalledWith("lost");
  });

  it("survives an event that is not an object", async () => {
    const { source } = fakeSource(["not an event", null]);
    const seen: unknown[] = [];

    await pumpEvents(source, (event) => seen.push(event), () => {});

    expect(seen).toEqual([{}, {}]);
  });
});

describe("endSession", () => {
  it("completes the session, detaches and stops the microphone", async () => {
    const { stream, stop } = fakeStream();
    const session: ClosableSession = { complete: vi.fn().mockResolvedValue(undefined), detach: vi.fn() };

    await endSession(session, stream, Promise.resolve(), 10);

    expect(session.complete).toHaveBeenCalledTimes(1);
    expect(session.detach).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("still stops the microphone when complete() throws", async () => {
    const { stream, stop } = fakeStream();
    const session: ClosableSession = {
      complete: vi.fn().mockRejectedValue(new Error("already gone")),
      detach: vi.fn(),
    };

    await endSession(session, stream, Promise.resolve(), 10);

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("does not hang when the reading loop never finishes", async () => {
    const { stream } = fakeStream();
    const session: ClosableSession = { complete: vi.fn().mockResolvedValue(undefined), detach: vi.fn() };

    await expect(endSession(session, stream, new Promise(() => {}), 5)).resolves.toBeUndefined();
  });
});
