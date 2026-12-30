import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The words the owner settled (DEVIATIONS.md 23), kept as a test so a screen built
 * later cannot quietly bring the old ones back.
 *
 * - The coach is Kullu. The plan's placement copy says Asha and is superseded.
 * - The level words are Building, Floor, Room and Corner office, not the design's
 *   Journey, Unit and "Big call".
 * - There is no named starting level: the design's "You're starting at Steady" stays
 *   out.
 * - Nothing may read like a CEFR or IELTS claim.
 *
 * This reads the source, not the copy at runtime: a screen that never renders still
 * ships its words.
 *
 * `src/lib/prompt` is left out on purpose. Its text is instructions to the model, not
 * words a person reads, and it is governed by the plan's own prompt sections instead.
 * The B1 sentence that lives there today is 9.1's change to make, not this guard's.
 */

const FORBIDDEN: { pattern: RegExp; why: string }[] = [
  { pattern: /\bAsha\b/, why: "the coach is Kullu" },
  { pattern: /\bBig call\b/i, why: "the corner office is called the corner office" },
  { pattern: /\bJourney\s+\d/i, why: "levels are Building and Floor" },
  { pattern: /\bUnit\s+\d/i, why: "levels are Building and Floor" },
  { pattern: /\bstarting at Steady\b/i, why: "there is no named starting level" },
  { pattern: /\bB1\b|\bB2\b|\bC1\b/, why: "no CEFR levels" },
  { pattern: /CEFR|IELTS|TOEFL/i, why: "no exam or framework claims" },
];

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (path.endsWith(join("lib", "prompt"))) continue;
      found.push(...sourceFiles(path));
    }
    else if (/\.(ts|tsx|css)$/.test(entry)) found.push(path);
  }
  return found;
}

describe("the owner's words", () => {
  const files = sourceFiles("src");

  it("has source to check", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it("never uses a word the owner replaced", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const { pattern, why } of FORBIDDEN) {
        const match = text.match(pattern);
        if (match) offenders.push(`${file}: "${match[0]}" (${why})`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
