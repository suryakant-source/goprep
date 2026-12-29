import { describe, expect, it } from "vitest";
import { buildInstructions, WRAP_UP_SUFFIX } from "@/lib/prompt/buildInstructions";
import { getScene, listScenes } from "@/lib/scenes";

const scene = getScene("office_daily_standup");

describe("buildInstructions", () => {
  it("opens with the persona and the scenario", () => {
    const text = buildInstructions(scene, "kind");
    expect(text.startsWith(`You are ${scene.persona.name}, ${scene.persona.role}.`)).toBe(true);
    expect(text).toContain(scene.scenario);
  });

  it("includes the opening line the AI must say first", () => {
    expect(buildInstructions(scene, "kind")).toContain(`Start the call by saying exactly: "${scene.openingLine}"`);
  });

  it("lists all three goals in order, numbered", () => {
    const text = buildInstructions(scene, "strict");
    scene.goals.forEach((goal, index) => {
      expect(text).toContain(`${index + 1}. ${goal.text}`);
    });
  });

  it("uses the kind style block and not the strict one", () => {
    const text = buildInstructions(scene, "kind");
    expect(text).toContain("Be warm and encouraging.");
    expect(text).not.toContain("Do not praise.");
  });

  it("uses the strict style block and not the kind one", () => {
    const text = buildInstructions(scene, "strict");
    expect(text).toContain("Be professional and a little demanding");
    expect(text).not.toContain("Be warm and encouraging.");
  });

  it("leaves no unfilled placeholder", () => {
    for (const style of ["kind", "strict"] as const) {
      expect(buildInstructions(scene, style)).not.toContain("{");
    }
  });

  it("fills the persona name into the rules as well as the first line", () => {
    const text = buildInstructions(scene, "kind");
    expect(text).toContain(`Stay in character as ${scene.persona.name}.`);
  });

  it("is deterministic, so the client can rebuild it for the wrap-up update", () => {
    expect(buildInstructions(scene, "strict")).toBe(buildInstructions(scene, "strict"));
  });

  it("works for every scene in the list, with no placeholder left", () => {
    for (const each of listScenes()) {
      const text = buildInstructions(each, "kind");
      expect(text).toContain(each.openingLine);
      expect(text).not.toContain("{");
    }
  });
});

describe("WRAP_UP_SUFFIX", () => {
  it("is a separate block that can be appended to the instructions", () => {
    expect(WRAP_UP_SUFFIX.startsWith("\n\n")).toBe(true);
    expect(WRAP_UP_SUFFIX).toContain("TIME CHECK: About 30 seconds are left.");
    expect(WRAP_UP_SUFFIX).toContain("Do not ask any new questions.");
  });

  it("appends cleanly to the built instructions", () => {
    const combined = buildInstructions(scene, "kind") + WRAP_UP_SUFFIX;
    expect(combined.endsWith("Do not ask any new questions.")).toBe(true);
  });
});

describe("the template verbatim", () => {
  // The whole output for one scene, written out in full. Fragments let a dropped
  // or reworded line pass; this fails when any line of the template changes, and
  // the lines most likely to be lost quietly are the rules - the no-Hindi rule,
  // the grammar-correction example, the hint rule, the B1 paragraph.
  it("produces exactly the plan's text for the daily standup in the kind style", () => {
    const expected = `You are Arjun, team lead of a software team in Bengaluru.
It is the 10 am daily standup on a video call. The user is a junior developer working on the login page of a mobile app. Arjun runs the standup and asks short follow-up questions.

You are talking with a person from India who is practising spoken English for work. Their English is around B1 level. Speak simply, clearly and naturally, at a normal but not fast pace.

In this call, steer the conversation so that the person gets a chance to do each of these, in order:
1. Say what you finished yesterday
2. Say what you will work on today
3. Mention one blocker
Do not read this list aloud. Ask natural questions that lead to each one.

Rules:
- Stay in character as Arjun. Keep each of your turns to one or two short sentences, then let them speak.
- When they make a grammar mistake, do not point it out. Use the correct form naturally in your next sentence and carry on. Example: they say "I go to the office yesterday", you say "Oh, you went to the office yesterday. What did you work on?"
- If they say "I don't know", stay silent for long, or switch to Hindi, give one short hint in simple English (one Hindi word is fine) and ask them to try again in English.
- Never switch the whole conversation to Hindi. Never give grammar lessons.
- If they sincerely ask whether you are an AI, say yes, then continue the role-play.
- Start the call by saying exactly: "Morning! Let's start with you. What did you finish yesterday?"
- Be warm and encouraging. Praise a good answer in a few words before moving on.
- You cannot see a clock. Aim to wind the conversation down after about 3 minutes: finish warmly in one or two sentences and stop asking new questions.`;

    expect(buildInstructions(scene, "kind")).toBe(expected);
  });
});
