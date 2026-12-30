import { SceneSchema } from "@/shared/schemas";
import type { Scene } from "@/shared/types";

/**
 * The seven checks every generated scene must pass (plan 7.4).
 *
 * "Accept only if all are true. Otherwise ask the model once more with the
 * reasons, then use a remix." This file is the "all are true" part: it returns
 * the reasons in the plan's own order, so the retry prompt can quote them back
 * to the model and a failure can be read by a person.
 *
 * The rules are checked on the parsed scene, not the raw JSON, so a scene that
 * does not parse is one reason rather than a crash.
 */

export const LIMITS = {
  title: 40,
  task: 90,
  scenario: 500,
  openingLine: 200,
  goal: 80,
  phrase: 90,
} as const;

export const ROOM_MINUTES = [3, 4] as const;
export const FINALE_MINUTES = 5;
/** "the person's last 32 lessons" (7.4 rule 5). */
export const RECENT_TITLES = 32;

/**
 * The blocked topics from 9.3, as a plain word list in code (7.4 rule 7). Word
 * matching is on whole words after lowercasing, so "cast" does not match "caste"
 * and "party" in "party of four" would match politics only if the word is listed
 * that way. Keep this list plain and readable: it is meant to be edited.
 */
export const BLOCKED_TOPICS: readonly string[] = [
  "politics", "political", "election", "elections", "minister", "government", "party",
  "religion", "religious", "temple", "mosque", "church", "prayer", "god", "festival",
  "caste", "casteism", "reservation", "community quota",
  "sex", "sexual", "dating", "date night", "girlfriend", "boyfriend", "tinder", "marriage",
  "violence", "violent", "fight", "hit", "attack", "abuse",
  "weapon", "weapons", "gun", "knife", "bomb",
  "suicide", "self-harm", "depression", "anxiety", "mental health",
  "drugs", "drug", "alcohol", "drunk", "beer", "wine", "smoking", "cigarette",
  "medical advice", "diagnosis", "medicine", "doctor", "hospital", "surgery",
  "legal advice", "lawyer", "court", "case filed", "police",
  "aadhaar", "pan card", "passport number", "bank account", "credit card", "otp", "password",
];

/** A web address, an email or a phone number (7.4 rule 6). */
const ADDRESS = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|org|net|io|co)\b/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE = /(\+?\d[\d\s-]{7,}\d)/;

export interface CheckOptions {
  /** 1 to 3 for a room, 4 for the corner office. */
  position: number;
  /** The person's last lessons' titles, newest first or any order; up to 32 are used. */
  recentTitles: string[];
}

export type CheckResult =
  | { ok: true; scene: Scene }
  | { ok: false; reasons: string[] };

/** Lowercase, drop punctuation, collapse spaces: the comparison 7.4 rule 5 asks for. */
export function normaliseTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every piece of text a scene puts in front of a person or a model. */
export function sceneTexts(scene: Scene): string[] {
  return [
    scene.title,
    scene.task,
    scene.scenario,
    scene.openingLine,
    scene.persona.name,
    scene.persona.role,
    ...scene.goals.flatMap((goal) => [goal.text, ...goal.starterPhrases]),
  ];
}

function lengthReason(label: string, text: string, max: number): string | null {
  return text.length > max ? `${label} is ${text.length} characters, the limit is ${max}` : null;
}

function blockedWordReason(text: string): string | null {
  const lower = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ")} `;
  for (const topic of BLOCKED_TOPICS) {
    if (lower.includes(` ${topic} `)) return `blocked topic: "${topic}"`;
  }
  return null;
}

function addressReason(text: string): string | null {
  if (EMAIL.test(text)) return "contains an email address";
  if (ADDRESS.test(text)) return "contains a web address";
  if (PHONE.test(text)) return "contains something that looks like a phone number";
  if (text.includes("{") || text.includes("}")) return "contains a brace";
  if (text.includes("[App:")) return "contains an app marker";
  return null;
}

/**
 * Run all seven checks. A pass returns the parsed scene, so the caller inserts
 * exactly what was checked.
 */
export function checkScene(candidate: unknown, options: CheckOptions): CheckResult {
  const reasons: string[] = [];

  const parsed = SceneSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      reasons.push(`${issue.path.join(".") || "scene"}: ${issue.message}`);
    }
    return { ok: false, reasons };
  }
  const scene = parsed.data as Scene;

  // Rule 1: exactly three goals, ids g1 to g3, two starter phrases each.
  const goalIds = scene.goals.map((goal) => goal.id);
  if (goalIds.join(",") !== "g1,g2,g3") reasons.push("goal ids must be g1, g2, g3 in order");
  scene.goals.forEach((goal, index) => {
    if (goal.starterPhrases.length !== 2) {
      reasons.push(`goal g${index + 1} needs exactly 2 starter phrases, has ${goal.starterPhrases.length}`);
    }
  });

  // Rule 2: lengths.
  for (const reason of [
    lengthReason("title", scene.title, LIMITS.title),
    lengthReason("task", scene.task, LIMITS.task),
    lengthReason("scenario", scene.scenario, LIMITS.scenario),
    lengthReason("openingLine", scene.openingLine, LIMITS.openingLine),
  ]) {
    if (reason) reasons.push(reason);
  }
  scene.goals.forEach((goal, index) => {
    const text = lengthReason(`goal g${index + 1}`, goal.text, LIMITS.goal);
    if (text) reasons.push(text);
    goal.starterPhrases.forEach((phrase, phraseIndex) => {
      const phraseReason = lengthReason(`goal g${index + 1} phrase ${phraseIndex + 1}`, phrase, LIMITS.phrase);
      if (phraseReason) reasons.push(phraseReason);
    });
  });

  // Rule 3: minutes. A corner office is the fourth position of a floor.
  const wanted: number[] = options.position === 4 ? [FINALE_MINUTES] : [...ROOM_MINUTES];
  if (!wanted.includes(scene.minutes as 3 | 4 | 5)) {
    reasons.push(
      options.position === 4
        ? `the corner office is ${FINALE_MINUTES} minutes, got ${scene.minutes}`
        : `a room is 3 or 4 minutes, got ${scene.minutes}`,
    );
  }

  // Rule 4: the model does not choose ids.
  if (!/^gen_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(scene.id)) {
    reasons.push("id must be gen_ followed by a uuid");
  }

  // Rule 5: no title from the person's last 32 lessons.
  const seen = new Set(options.recentTitles.slice(0, RECENT_TITLES).map(normaliseTitle));
  if (seen.has(normaliseTitle(scene.title))) reasons.push("title repeats one of the last 32 lessons");

  // Rules 6 and 7: no addresses or app markers, no blocked topic, in any field.
  for (const text of sceneTexts(scene)) {
    const address = addressReason(text);
    if (address) reasons.push(`${address}: "${text.slice(0, 60)}"`);
    const blocked = blockedWordReason(text);
    if (blocked) reasons.push(`${blocked}: "${text.slice(0, 60)}"`);
  }

  return reasons.length === 0 ? { ok: true, scene } : { ok: false, reasons };
}
