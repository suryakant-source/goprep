import { describe, expect, it } from "vitest";
import { ROOM_SECONDS, TOPICS, clockFraction, clockLabel, pickTopic, roomLine } from "@/lib/play/game";

describe("the topics", () => {
  it("are work situations a person can actually speak about", () => {
    expect(TOPICS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(TOPICS.map((topic) => topic.id)).size).toBe(TOPICS.length);
    expect(TOPICS.every((topic) => topic.prompt.length > 20 && topic.nudge.length > 5)).toBe(true);
  });

  it("never repeats the topic on screen", () => {
    const first = TOPICS[0];
    const next = pickTopic(first.id, () => 0);
    expect(next.id).not.toBe(first.id);
  });

  it("picks from the first topic when there is nothing on screen", () => {
    expect(pickTopic(null, () => 0).id).toBe(TOPICS[0].id);
  });
});

describe("the clock", () => {
  it("counts down in minutes and seconds", () => {
    expect(clockLabel(60)).toBe("1:00");
    expect(clockLabel(7)).toBe("0:07");
    expect(clockLabel(-3)).toBe("0:00");
  });

  it("fills from nothing to everything", () => {
    expect(clockFraction(ROOM_SECONDS)).toBe(0);
    expect(clockFraction(30)).toBeCloseTo(0.5);
    expect(clockFraction(0)).toBe(1);
    expect(clockFraction(-10)).toBe(1);
  });

  it("says something different at each part of the room", () => {
    expect(roomLine("idle", ROOM_SECONDS)).toContain("Say it out loud");
    expect(roomLine("running", 55)).toContain("Keep going");
    expect(roomLine("running", 30)).toContain("Halfway");
    expect(roomLine("running", 15)).toContain("Land it");
    expect(roomLine("running", 4)).toContain("Finish the sentence");
    expect(roomLine("done", 0)).toContain("Time");
  });
});
