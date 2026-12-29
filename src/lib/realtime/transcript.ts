import type { Speaker, TranscriptTurn } from "@/shared/types";

/**
 * Transcript assembler (plan section 8.4). Pure: no browser APIs, no timers of
 * its own - the clock is injected so speaking time is testable.
 *
 * Field names on the events (`item_id`, `transcript`, `delta`) are the ones the
 * plan expects; task D1 confirms them against raw events on the first live call
 * and this table is updated if they differ.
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

function transcriptionText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "object" && value !== null) {
    const text = (value as { text?: unknown }).text;
    if (typeof text === "string" && text.trim().length > 0) return text.trim();
  }
  return null;
}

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
  private geminiUserSeq = 0;
  private geminiAiSeq = 0;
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
    // Gemini Live delivers everything inside `serverContent`, with transcriptions
    // as objects rather than the OpenAI-shaped delta events below. Both are handled
    // because the provider is a switch, not a rewrite.
    if (event.type === "serverContent" || event.type === "server_content") {
      this.onServerContent(event);
      return;
    }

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

  /**
   * Gemini's streamed turn. `inputTranscription` is the user, `outputTranscription`
   * is the coach, each `{ text, finished }`; `turnComplete` ends the exchange.
   *
   * Gemini does not give per-turn ids, so they are synthesised from the turn
   * counters. An interim transcription that is later replaced would duplicate text,
   * so text is appended only when the chunk is new.
   */
  private onServerContent(event: RealtimeServerEvent): void {
    const userText = transcriptionText(event.inputTranscription ?? event.input_transcription);
    if (userText) this.appendGemini("user", userText);

    const aiText = transcriptionText(event.outputTranscription ?? event.output_transcription);
    if (aiText) this.appendGemini("ai", aiText);

    if (event.turnComplete === true || event.turn_complete === true) {
      this.geminiUserSeq += 1;
      this.geminiAiSeq += 1;
    }
  }

  private appendGemini(speaker: Speaker, text: string): void {
    const seq = speaker === "user" ? this.geminiUserSeq : this.geminiAiSeq;
    const id = `${speaker === "user" ? "u" : "a"}${seq}`;
    const existing = this.items.get(id);
    if (existing) {
      existing.text = existing.text.length === 0 ? text : `${existing.text} ${text}`;
      return;
    }
    this.items.set(id, { speaker, text, partial: "" });
    this.order.push(id);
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
