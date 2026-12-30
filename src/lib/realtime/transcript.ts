import type { Speaker, TranscriptTurn } from "@/shared/types";

/**
 * The OpenAI-shaped transcript assembler (plan section 8.4). Pure: no browser
 * APIs, no timers of its own - the clock is injected so speaking time is testable.
 *
 * This is the `openai` provider's path, kept behind the provider switch. The
 * `gemini` provider no longer comes through here: the Live Interactions API sends
 * `output.transcript.*` events, which `liveTranscript.ts` reads (Phase 2, P0-1).
 */

export interface RealtimeServerEvent {
  type: string;
  [key: string]: unknown;
}

interface ItemState {
  speaker: Speaker;
  text: string;
  partial: string;
}

const COULD_NOT_TRANSCRIBE = "[could not transcribe]";

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
}

export class TranscriptAssembler {
  private readonly order: string[] = [];
  private readonly items = new Map<string, ItemState>();
  private readonly now: () => number;
  private speechStart: number | null = null;
  private speakingMs = 0;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  get userSpeakingMs(): number {
    return this.speakingMs;
  }

  /** Live caption text for one item, or an empty string when it has none yet. */
  caption(itemId: string): string {
    const item = this.items.get(itemId);
    if (!item) return "";
    return item.text || item.partial;
  }

  /** The item ids in arrival order, for a caption view that shows the last few. */
  get itemOrder(): string[] {
    return [...this.order];
  }

  handleEvent(event: RealtimeServerEvent): void {
    switch (event.type) {
      case "conversation.item.added":
        this.onItemAdded(event);
        return;
      case "conversation.item.input_audio_transcription.delta":
        this.onDelta(event, "user");
        return;
      case "conversation.item.input_audio_transcription.completed":
        this.onFinal(event, "user");
        return;
      case "conversation.item.input_audio_transcription.failed":
        this.onFailed(event);
        return;
      case "response.output_audio_transcript.delta":
        this.onDelta(event, "ai");
        return;
      case "response.output_audio_transcript.done":
        this.onFinal(event, "ai");
        return;
      case "input_audio_buffer.speech_started":
        this.speechStart = this.now();
        return;
      case "input_audio_buffer.speech_stopped":
        if (this.speechStart !== null) {
          this.speakingMs += this.now() - this.speechStart;
          this.speechStart = null;
        }
        return;
      default:
        // `error` is forwarded to the state machine by the caller; anything not
        // in the table is ignored.
        return;
    }
  }

  toTranscript(): TranscriptTurn[] {
    const turns: TranscriptTurn[] = [];
    for (const itemId of this.order) {
      const item = this.items.get(itemId);
      if (!item) continue;
      const text = item.text.trim();
      if (text.length === 0) continue;
      turns.push({ itemId, speaker: item.speaker, text, order: turns.length });
    }
    return turns;
  }

  private onItemAdded(event: RealtimeServerEvent): void {
    const item = asRecord(event.item);
    if (!item) return;
    if (asString(item.type) !== "message") return;
    const id = asString(item.id);
    if (!id) return;
    const speaker = this.speakerOf(asString(item.role));
    if (!this.items.has(id)) {
      this.items.set(id, { speaker, text: "", partial: "" });
      this.order.push(id);
    }
  }

  private onDelta(event: RealtimeServerEvent, speaker: Speaker): void {
    const id = this.ensureItem(asString(event.item_id), speaker);
    if (!id) return;
    const item = this.items.get(id);
    const delta = asString(event.delta);
    if (!item || !delta) return;
    item.partial += delta;
  }

  private onFinal(event: RealtimeServerEvent, speaker: Speaker): void {
    const id = this.ensureItem(asString(event.item_id), speaker);
    if (!id) return;
    const item = this.items.get(id);
    if (!item) return;
    const transcript = asString(event.transcript);
    item.text = transcript ?? item.partial;
    item.partial = "";
  }

  private onFailed(event: RealtimeServerEvent): void {
    const id = this.ensureItem(asString(event.item_id), "user");
    if (!id) return;
    const item = this.items.get(id);
    if (!item) return;
    item.text = COULD_NOT_TRANSCRIBE;
    item.partial = "";
  }

  /** A final or delta event for an id we never saw added is appended at the end. */
  private ensureItem(itemId: string | undefined, speaker: Speaker): string | undefined {
    if (!itemId) return undefined;
    if (!this.items.has(itemId)) {
      this.items.set(itemId, { speaker, text: "", partial: "" });
      this.order.push(itemId);
    }
    return itemId;
  }

  private speakerOf(role: string | undefined): Speaker {
    return role === "assistant" ? "ai" : "user";
  }
}
