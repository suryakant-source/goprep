import { describe, expect, it } from "vitest";
import type { WarmupCard } from "@/lib/cards/build";
import { answer, currentItem, progress, resultsPayload, score, startSession } from "@/lib/cards/session";

function card(id: string | null, answerText: string): WarmupCard {
  return { id, kind: id ? "fix" : "phrase", prompt: `said ${answerText}`, answer: answerText, why: "", box: 0 };
}

const set = [card("a", "one"), card("b", "two"), card(null, "three")];

describe("startSession", () => {
  it("queues the set in order and counts the cards", () => {
    const session = startSession(set);
    expect(session.queue).toHaveLength(3);
    expect(session.cards).toBe(3);
    expect(session.total).toBe(3);
    expect(session.answered).toBe(0);
    expect(session.complete).toBe(false);
    expect(currentItem(session)?.card.answer).toBe("one");
  });

  it("is complete at once when there is nothing to ask", () => {
    expect(startSession([]).complete).toBe(true);
    expect(progress(startSession([]))).toBe(0);
  });
});

describe("a right answer", () => {
  it("saves the first try and moves on without a repeat", () => {
    const session = answer(startSession(set), true);
    expect(session.repeats).toBe(0);
    expect(session.queue).toHaveLength(2);
    expect(resultsPayload(session)).toEqual([{ id: "a", correct: true }]);
    expect(currentItem(session)?.card.answer).toBe("two");
  });
});

describe("a wrong answer", () => {
  it("comes back at the end of the set, once", () => {
    let session = answer(startSession(set), false);
    expect(session.repeats).toBe(1);
    expect(session.queue.map((item) => item.card.answer)).toEqual(["two", "three", "one"]);
    expect(session.queue[2].attempt).toBe(2);
    expect(session.total).toBe(4);
  });

  it("does not queue a third time when the repeat is wrong again", () => {
    let session = startSession([card("a", "one")]);
    session = answer(session, false);
    expect(session.queue).toHaveLength(1);
    session = answer(session, false);
    expect(session.queue).toHaveLength(0);
    expect(session.complete).toBe(true);
    expect(session.repeats).toBe(1);
  });

  it("keeps only the first try in the results, so a lucky repeat cannot move a card", () => {
    let session = startSession([card("a", "one")]);
    session = answer(session, false);
    session = answer(session, true);
    expect(resultsPayload(session)).toEqual([{ id: "a", correct: false }]);
  });
});

describe("filler phrase cards", () => {
  it("are never saved, however they are answered", () => {
    let session = startSession([card(null, "filler")]);
    session = answer(session, true);
    expect(resultsPayload(session)).toEqual([]);
  });

  it("come back at the end like any other card", () => {
    let session = startSession([card(null, "filler")]);
    session = answer(session, false);
    expect(session.queue).toHaveLength(1);
    expect(resultsPayload(session)).toEqual([]);
  });
});

describe("progress", () => {
  it("counts a repeat as part of the set, so the bar does not go backwards", () => {
    let session = startSession([card("a", "one"), card("b", "two")]);
    session = answer(session, false);
    expect(session.total).toBe(3);
    expect(progress(session)).toBeCloseTo(1 / 3);
    session = answer(session, true);
    expect(progress(session)).toBeCloseTo(2 / 3);
    session = answer(session, true);
    expect(progress(session)).toBe(1);
    expect(session.complete).toBe(true);
  });
});

describe("score", () => {
  it("counts first tries, not repeats", () => {
    let session = startSession([card("a", "one"), card("b", "two")]);
    session = answer(session, false);
    session = answer(session, true);
    session = answer(session, true);
    expect(score(session)).toEqual({ right: 1, wrong: 1 });
  });
});

describe("answering past the end", () => {
  it("changes nothing", () => {
    let session = startSession([card("a", "one")]);
    session = answer(session, true);
    const after = answer(session, true);
    expect(after).toEqual(session);
  });
});
