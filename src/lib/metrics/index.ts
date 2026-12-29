import type { TranscriptTurn } from "@/shared/types";

/**
 * Metrics from section 9 of the plan, all pure functions over the user's turns.
 *
 * One amendment (DEVIATIONS.md): `like` is not counted as a filler. The plan
 * allowed counting it only after a comma or at the start of a clause and
 * otherwise leaving it out, which cannot be unit-tested; the filler list below
 * is the whole set.
 */

export interface Metrics {
  userWords: number;
  wordsPerMinute: number | null;
  fillerCount: number;
  fillersPer100Words: number;
  topFillers: { word: string; count: number }[];
  slips: { ruleId: string; said: string; better: string; why: string }[];
}

export const FILLERS = [
  "um",
  "umm",
  "uh",
  "uhh",
  "hmm",
  "basically",
  "actually",
  "you know",
  "i mean",
  "kind of",
  "sort of",
] as const;

export interface SlipRule {
  ruleId: string;
  pattern: RegExp;
  better: string;
  why: string;
}

export const SLIP_RULES: SlipRule[] = [
  {
    ruleId: "passed_out",
    pattern: /\bpassed out (from|of|in)\b/i,
    better: "I graduated from ...",
    why: '"Passed out" means fainted.',
  },
  {
    ruleId: "am_having",
    pattern: /\bi am having (\d+|a|an|two|three)\b/i,
    better: "I have ...",
    why: 'Use "have" for things you own or experience.',
  },
  {
    ruleId: "working_since",
    pattern: /\bi am (working|studying|living) .* since\b/i,
    better: "I have been working ... since ...",
    why: 'Use present perfect with "since".',
  },
  {
    ruleId: "doubt_question",
    pattern: /\bi have (a|one|some) doubts?\b/i,
    better: "I have a question",
    why: '"Doubt" sounds like you don\'t believe something.',
  },
  {
    ruleId: "do_the_needful",
    pattern: /\bdo the needful\b/i,
    better: "Say the exact action.",
    why: "Vague and old-fashioned.",
  },
  {
    ruleId: "revert_back",
    pattern: /\brevert back\b/i,
    better: '"get back to you" or "reply"',
    why: '"Revert" means go back to an earlier state.',
  },
  {
    ruleId: "only_trailing",
    pattern: /\b(only)\s*[.!?]?\s*$/i,
    better: 'Drop "only".',
    why: 'Trailing "only" sounds unnatural in English.',
  },
  {
    ruleId: "hundred_percent",
    pattern: /\b(give|giving) (my )?100 ?(percent|%)/i,
    better: "I'm fully committed to ...",
    why: "A cliché interviewers hear constantly.",
  },
  {
    ruleId: "sorry_english",
    pattern: /\bmy english is (not|very) (good|bad|weak)\b/i,
    better: "Let me put that another way.",
    why: "Don't apologise for your English.",
  },
];

const MAX_SLIPS = 5;

/** The user's turns, in transcript order. */
export function userTurns(transcript: TranscriptTurn[]): TranscriptTurn[] {
  return transcript
    .filter((turn) => turn.speaker === "user")
    .slice()
    .sort((a, b) => a.order - b.order);
}

/** Lower-case words that contain at least one letter. */
export function countWords(text: string): number {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => /[a-z]/.test(token)).length;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word or whole-phrase, case-insensitive, counted across the given text. */
export function countFillerIn(text: string, filler: string): number {
  const pattern = new RegExp(`\\b${escapeRegExp(filler)}\\b`, "gi");
  return text.match(pattern)?.length ?? 0;
}

export function countFillers(text: string): { total: number; counts: Map<string, number> } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const filler of FILLERS) {
    const count = countFillerIn(text, filler);
    if (count > 0) {
      counts.set(filler, count);
      total += count;
    }
  }
  return { total, counts };
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/** Each matched sentence once per rule, at most five slips in total. */
export function findSlips(
  transcript: TranscriptTurn[],
): { ruleId: string; said: string; better: string; why: string }[] {
  const slips: { ruleId: string; said: string; better: string; why: string }[] = [];
  const seen = new Set<string>();

  for (const rule of SLIP_RULES) {
    for (const turn of userTurns(transcript)) {
      if (slips.length >= MAX_SLIPS) return slips;
      if (!rule.pattern.test(turn.text)) continue;
      const sentence =
        sentencesOf(turn.text).find((candidate) => rule.pattern.test(candidate)) ??
        turn.text.trim();
      const key = `${rule.ruleId}::${sentence}`;
      if (seen.has(key)) continue;
      seen.add(key);
      slips.push({ ruleId: rule.ruleId, said: sentence, better: rule.better, why: rule.why });
    }
  }

  return slips;
}

export function computeMetrics(
  transcript: TranscriptTurn[],
  userSpeakingMs: number,
): Metrics {
  const turns = userTurns(transcript);
  const text = turns.map((turn) => turn.text).join(" ");
  const userWords = countWords(text);

  const wordsPerMinute =
    userSpeakingMs < 20000 ? null : Math.round(userWords / (userSpeakingMs / 60000));

  const { total: fillerCount, counts } = countFillers(text);
  const fillersPer100Words =
    userWords === 0 ? 0 : Math.round((fillerCount / userWords) * 100 * 10) / 10;

  const topFillers = [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => (b.count - a.count) || a.word.localeCompare(b.word))
    .slice(0, 3);

  return {
    userWords,
    wordsPerMinute,
    fillerCount,
    fillersPer100Words,
    topFillers,
    slips: findSlips(transcript),
  };
}
