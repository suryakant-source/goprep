import type { Scene } from "@/shared/types";
import { checkScene } from "./checks";
import { FINALE_MINUTES, FLOOR_SYSTEM_PROMPT, buildFloorUserMessage, type FloorRequestInput } from "./prompt";
import { TWISTS, remixScene, type FinishedLesson } from "./remix";

/**
 * Generating a floor (plan 7.4 and 9.3).
 *
 * One request, four scenes back. Every scene is checked against the seven rules.
 * A failure is not thrown away: 7.4 says "ask the model once more with the
 * reasons, then use a remix", so the second request carries the reasons, and any
 * scene that still fails is replaced by a remix of a catalogue scene the person
 * finished longest ago. There is always a next room.
 *
 * The model client is passed in, so this file never imports one. A test drives
 * the whole retry and remix path with a fake client; the real client is one
 * adapter in the route.
 */

export const SCENES_PER_FLOOR = 4;
export const FINALE_POSITION = 4;

export interface FloorClient {
  /** Returns whatever the model returned, parsed from JSON. Throws on a transport error. */
  generateFloor(system: string, user: string): Promise<unknown>;
}

export interface GenerateFloorOptions {
  client: FloorClient;
  input: FloorRequestInput;
  /** Makes a `gen_<uuid>` id, so the model never chooses one and a test is deterministic. */
  newId: () => string;
  /** Catalogue scenes the person has finished, oldest first, for the remix fallback. */
  remixCandidates?: FinishedLesson[];
}

export interface FloorResult {
  scenes: Scene[];
  /** "generated" when the model's answer was accepted, "mixed" when at least one scene was remixed. */
  source: "generated" | "mixed";
  /** How many requests were made: 1, or 2 after a rejection. */
  attempts: number;
  /** Every reason a scene was rejected, across both attempts. */
  reasons: string[];
  /** How many of the four seats came from a remix rather than the model. */
  remixed: number;
}

function asSceneArray(raw: unknown): unknown[] | null {
  if (Array.isArray(raw)) return raw;
  const scenes = (raw as { scenes?: unknown })?.scenes;
  return Array.isArray(scenes) ? scenes : null;
}

interface Judged {
  /** The scenes that passed, by seat: 1 to 3 are rooms, 4 is the corner office. */
  accepted: Map<number, Scene>;
  /** The seats that did not pass, with the reasons. */
  failures: { position: number; reasons: string[] }[];
  /** Every reason, prefixed with the seat, for the retry message. */
  reasons: string[];
}

function judge(raw: unknown, input: FloorRequestInput, newId: () => string): Judged {
  const candidates = asSceneArray(raw);
  if (!candidates || candidates.length !== SCENES_PER_FLOOR) {
    const reason = `the answer was not ${SCENES_PER_FLOOR} scenes`;
    return {
      accepted: new Map(),
      failures: Array.from({ length: SCENES_PER_FLOOR }, (_, index) => ({ position: index + 1, reasons: [reason] })),
      reasons: [reason],
    };
  }

  const accepted = new Map<number, Scene>();
  const failures: { position: number; reasons: string[] }[] = [];
  const reasons: string[] = [];

  candidates.forEach((candidate, index) => {
    const position = index + 1;
    // Rule 4: the model does not choose ids, so the id is set before the check.
    const withId = candidate && typeof candidate === "object" ? { ...(candidate as object), id: newId() } : candidate;
    const result = checkScene(withId, { position, recentTitles: input.recentTitles });
    if (result.ok) {
      accepted.set(position, result.scene);
    } else {
      failures.push({ position, reasons: result.reasons });
      reasons.push(...result.reasons.map((reason) => `scene ${position}: ${reason}`));
    }
  });

  return { accepted, failures, reasons };
}

/** The second request: the first message, plus what was wrong with the answer. */
export function buildRetryUserMessage(userMessage: string, reasons: string[]): string {
  return [
    userMessage,
    "",
    "YOUR PREVIOUS ANSWER WAS REJECTED. Fix these problems and return 4 scenes again:",
    ...reasons.map((reason) => `- ${reason}`),
  ].join("\n");
}

/**
 * Generate one floor: ask, check, ask once more with the reasons, then remix
 * whatever is still wrong.
 */
export async function generateFloor({
  client,
  input,
  newId,
  remixCandidates = [],
}: GenerateFloorOptions): Promise<FloorResult> {
  const userMessage = buildFloorUserMessage(input);

  const first = judge(await client.generateFloor(FLOOR_SYSTEM_PROMPT, userMessage), input, newId);
  if (first.failures.length === 0) {
    return { scenes: seats(first.accepted), source: "generated", attempts: 1, reasons: [], remixed: 0 };
  }

  const retry = judge(
    await client.generateFloor(FLOOR_SYSTEM_PROMPT, buildRetryUserMessage(userMessage, first.reasons)),
    input,
    newId,
  );

  if (retry.failures.length === 0) {
    return {
      scenes: seats(retry.accepted),
      source: "generated",
      attempts: 2,
      reasons: first.reasons,
      remixed: 0,
    };
  }

  const scenes = fillWithRemixes(retry.accepted, retry.failures, remixCandidates, newId);
  return {
    scenes,
    source: "mixed",
    attempts: 2,
    reasons: [...first.reasons, ...retry.reasons],
    remixed: retry.failures.length,
  };
}

function seats(accepted: Map<number, Scene>): Scene[] {
  const scenes: Scene[] = [];
  for (let position = 1; position <= SCENES_PER_FLOOR; position += 1) {
    const scene = accepted.get(position);
    if (!scene) throw new Error(`seat ${position} has no scene`);
    scenes.push(scene);
  }
  return scenes;
}

/**
 * The scenes that passed keep their seat; each failure is replaced by a remix of a
 * catalogue scene, oldest finished first, never the same source twice on one
 * floor. A corner office is five minutes whichever scene it came from, because
 * 7.4's minutes rule is about the seat, not the source.
 */
function fillWithRemixes(
  accepted: Map<number, Scene>,
  failures: { position: number }[],
  candidates: FinishedLesson[],
  newId: () => string,
): Scene[] {
  const failed = new Set(failures.map((failure) => failure.position));
  const unused = [...candidates];

  const scenes: Scene[] = [];
  for (let position = 1; position <= SCENES_PER_FLOOR; position += 1) {
    const kept = accepted.get(position);
    if (!failed.has(position) && kept) {
      scenes.push(kept);
      continue;
    }
    const source = unused.shift();
    if (!source) throw new Error("a scene failed and there is no catalogue scene to remix");
    const twist =
      position === FINALE_POSITION ? TWISTS.hard[0] : TWISTS.gentle[(position - 1) % TWISTS.gentle.length];
    const remixed = remixScene({ scene: source.scene, difficulty: source.difficulty, twist, id: newId() });
    scenes.push({
      ...remixed.scene,
      minutes: position === FINALE_POSITION ? FINALE_MINUTES : remixed.scene.minutes,
    });
  }
  return scenes;
}
