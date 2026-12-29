import { describe, expect, it } from "vitest";
import { decideClose, isStale, STALE_CALL_MS, type CallRow } from "@/lib/calls/closeCall";
import type { CompleteCallRequest } from "@/shared/types";

const now = new Date("2026-12-29T12:00:00.000Z");
const body: CompleteCallRequest = {
  transcript: [{ itemId: "i1", speaker: "user", text: "Hello", order: 0 }],
  durationSec: 120,
  userSpeakingMs: 45_000,
  endedBy: "user",
};
const startedRow: CallRow = {
  id: "c1",
  user_id: "u1",
  status: "started",
  started_at: "2026-12-29T11:58:00.000Z",
};

describe("decideClose", () => {
  it("closes a started call with the client's transcript", () => {
    const outcome = decideClose({ call: startedRow, userId: "u1", body, now });
    expect(outcome.kind).toBe("close");
    if (outcome.kind !== "close") return;
    expect(outcome.patch.status).toBe("completed");
    expect(outcome.patch.transcript).toHaveLength(1);
    expect(outcome.patch.duration_sec).toBe(120);
    expect(outcome.patch.ended_at).toBe(now.toISOString());
  });

  it("is idempotent: a second close changes nothing", () => {
    const outcome = decideClose({
      call: { ...startedRow, status: "completed" },
      userId: "u1",
      body,
      now,
    });
    expect(outcome).toEqual({ kind: "already_closed", status: "completed" });
  });

  it("refuses a call that belongs to someone else", () => {
    expect(decideClose({ call: startedRow, userId: "u2", body, now }).kind).toBe("forbidden");
  });

  it("reports a missing call rather than inventing one", () => {
    expect(decideClose({ call: null, userId: "u1", body, now }).kind).toBe("not_found");
  });

  it("never trusts a duration longer than the wall clock", () => {
    const outcome = decideClose({
      call: startedRow,
      userId: "u1",
      body: { ...body, durationSec: 99_999 },
      now,
    });
    if (outcome.kind !== "close") throw new Error("expected a close");
    expect(outcome.patch.duration_sec).toBe(120);
  });

  it("falls back to the wall clock when the browser reports nothing", () => {
    const outcome = decideClose({ call: startedRow, userId: "u1", body: { ...body, durationSec: 0 }, now });
    if (outcome.kind !== "close") throw new Error("expected a close");
    expect(outcome.patch.duration_sec).toBe(120);
  });
});

describe("isStale", () => {
  it("is false inside the window and true outside it", () => {
    expect(isStale(new Date(now.getTime() - STALE_CALL_MS + 1000).toISOString(), now)).toBe(false);
    expect(isStale(new Date(now.getTime() - STALE_CALL_MS - 1000).toISOString(), now)).toBe(true);
  });

  it("treats an unparseable start as stale rather than as running", () => {
    expect(isStale("not a date", now)).toBe(true);
  });
});
