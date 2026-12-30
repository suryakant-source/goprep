/**
 * What the generator picks, and how it stays new (plan 7.3).
 *
 * "Theme: the least recently used from the track's list, then the lowest
 * md5(user_id || theme) to break ties, so people do not all get the same order."
 *
 * The tie-break hash is a parameter rather than a call inside, for one honest
 * reason: the plan says md5, and the Web Crypto available where this runs has no
 * md5. So the decision is written against a `Hash` function, the default is a
 * small stable hash that needs nothing, and a caller with `node:crypto` can pass
 * md5 and get the plan's exact ordering. The property that matters - the same
 * person always gets the same order, and two people usually do not - holds either
 * way.
 *
 * "Twists: 2 per floor from the list, never the same pair as the floor before.
 * The corner office always gets one twist from group B."
 */

export type Hash = (input: string) => string;

/**
 * FNV-1a, 32 bits, as eight hex characters. Stable across runs and platforms, which
 * is all a tie-break needs. It is not a security hash and is not used as one.
 */
export const stableHash: Hash = (input: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
};

export interface ThemeUse {
  theme: string;
  /** ISO timestamp of the last time this theme was used. Null if it never was. */
  lastUsedAt: string | null;
}

/**
 * The least recently used theme. Never-used themes come first, then the oldest, and
 * a tie is broken by the hash so a whole cohort of new people does not start on the
 * same theme.
 */
export function chooseTheme(themes: string[], used: ThemeUse[], seed: string, hash: Hash = stableHash): string {
  if (themes.length === 0) throw new Error("a track needs at least one theme");
  const lastUse = new Map(used.map((entry) => [entry.theme, entry.lastUsedAt]));

  return [...themes].sort((left, right) => {
    const a = lastUse.get(left) ?? null;
    const b = lastUse.get(right) ?? null;
    if (a === null && b !== null) return -1;
    if (b === null && a !== null) return 1;
    if (a !== null && b !== null && a !== b) return a < b ? -1 : 1;
    const ha = hash(`${seed}${left}`);
    const hb = hash(`${seed}${right}`);
    if (ha !== hb) return ha < hb ? -1 : 1;
    return left < right ? -1 : 1;
  })[0];
}

function pairKey(pair: string[]): string {
  return [...pair].sort().join("\u0000");
}

/**
 * Two twists for a floor, never the same pair as the floor before. The choice is
 * deterministic for a seed, so a retried request gets the same floor rather than a
 * different one.
 */
export function chooseTwists(gentle: string[], previous: string[], seed: string, hash: Hash = stableHash): string[] {
  const pool = gentle.filter((twist) => !previous.includes(twist));
  const usable = pool.length >= 2 ? pool : gentle;
  const ordered = [...usable].sort((left, right) => {
    const ha = hash(`${seed}:${left}`);
    const hb = hash(`${seed}:${right}`);
    if (ha !== hb) return ha < hb ? -1 : 1;
    return left < right ? -1 : 1;
  });

  const first = ordered[0];
  const second = ordered[1];
  if (!second) throw new Error("a floor needs two twists");
  if (previous.length === 2 && pairKey([first, second]) === pairKey(previous)) {
    // Every pair was the same pair: take the next twist instead of repeating it.
    const third = ordered[2] ?? gentle.find((twist) => twist !== first);
    if (third) return [first, third];
  }
  return [first, second];
}

/** The corner office's extra twist, always from group B (7.3). */
export function chooseFinaleTwist(hard: string[], seed: string, hash: Hash = stableHash): string {
  if (hard.length === 0) throw new Error("group B needs at least one twist");
  return [...hard].sort((left, right) => {
    const ha = hash(`${seed}:finale:${left}`);
    const hb = hash(`${seed}:finale:${right}`);
    if (ha !== hb) return ha < hb ? -1 : 1;
    return left < right ? -1 : 1;
  })[0];
}

export const SKILLS = ["fluency", "clarity", "grammar", "confidence"] as const;
export type Skill = (typeof SKILLS)[number];

/**
 * "Skill focus: the weakest skill, used in at least 2 of the 4 lessons" (7.3). A skill
 * with no samples yet is not the weakest: it is unknown, and the person's first floor
 * should not be built around a number nobody has measured.
 */
export function weakestSkill(ratings: Partial<Record<Skill, { rating: number; samples: number }>>): Skill {
  const measured = SKILLS.map((skill) => ({ skill, ...(ratings[skill] ?? { rating: 0, samples: 0 }) })).filter(
    (entry) => entry.samples > 0,
  );
  if (measured.length === 0) return "clarity";
  return [...measured].sort((left, right) => {
    if (left.rating !== right.rating) return left.rating - right.rating;
    return SKILLS.indexOf(left.skill) - SKILLS.indexOf(right.skill);
  })[0].skill;
}
