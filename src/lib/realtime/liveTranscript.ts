/**
 * The live transcript, in the shape the Live Interactions API actually sends.
 *
 * The events are `output.transcript.start`, `output.transcript.delta` and
 * `output.transcript.stop`, each carrying a `transcript_id`; the start event says
 * which side of the call the line belongs to (`source`). Despite the `output.`
 * prefix they cover both speakers. No setting turns them on.
 *
 * Pure: no browser APIs, no timers, so every case below is a unit test.
 */

export interface LiveTurn {
  itemId: string;
  speaker: "user" | "ai";
  text: string;
  order: number;
}

interface Line {
  speaker: "user" | "ai";
  final: string;
  interim: string;
  closed: boolean;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

export class LiveTranscript {
  private readonly lines = new Map<string, Line>();
  /** Event types seen and how often. Saved with the call, so a changed API is visible. */
  readonly seen: Record<string, number> = {};

  handle(event: Record<string, unknown>): void {
    const type = text(event.event_type) || "unknown";
    this.seen[type] = (this.seen[type] ?? 0) + 1;
    const id = text(event.transcript_id);
    if (type === "output.transcript.start" && id) {
      this.lines.set(id, {
        speaker: event.source === "user" ? "user" : "ai",
        final: "",
        interim: "",
        closed: false,
      });
      return;
    }
    const line = this.lines.get(id);
    if (!line) return;
    if (type === "output.transcript.delta") {
      if (event.transcription_type === "interim") line.interim = text(event.text);
      else {
        line.final += text(event.text);
        line.interim = "";
      }
    }
    if (type === "output.transcript.stop") {
      // A line that closed with only a guess keeps the guess: a lost sentence is worse.
      if (!line.final.trim()) line.final = line.interim;
      line.interim = "";
      line.closed = true;
    }
  }

  /** How many events of each type arrived, as one number, for `eventsSeen`. */
  get eventCount(): number {
    return Object.values(this.seen).reduce((sum, n) => sum + n, 0);
  }

  /** For captions: includes words still being recognised. */
  captions(last = 4): { id: string; speaker: "user" | "ai"; text: string; interim: string }[] {
    return [...this.lines]
      .map(([id, l]) => ({
        id,
        speaker: l.speaker,
        text: (l.final + l.interim).trim(),
        interim: l.final.trim() ? l.interim.trim() : "",
      }))
      .filter((l) => l.text)
      .slice(-last);
  }

  toTranscript(): LiveTurn[] {
    const turns: LiveTurn[] = [];
    for (const [itemId, l] of this.lines) {
      const t = (l.final || l.interim).replace(/\s+/g, " ").trim();
      if (!t) continue;
      const prev = turns[turns.length - 1];
      if (prev && prev.speaker === l.speaker) prev.text += " " + t; // one person, one turn
      else turns.push({ itemId, speaker: l.speaker, text: t, order: turns.length });
    }
    return turns;
  }
}
