/**
 * How long the learner actually spoke (P0-2, fault F4).
 *
 * Phase 1 summed `input_audio_buffer.speech_started`, which is an OpenAI event
 * that this provider never sends, so `userSpeakingMs` was always 0 and words per
 * minute was always empty. The microphone is the honest source: an AnalyserNode
 * on the local stream, sampled every 50 ms, counted only while the coach's own
 * audio is not playing (otherwise a call on speakers measures the coach).
 *
 * The counting is pure and testable; only `attachSpeechMeter` touches the browser.
 */

export const SPEECH_RMS_THRESHOLD = 0.015;
export const SAMPLE_MS = 50;

export class SpeechMeter {
  private speaking = false;
  private ms = 0;

  constructor(private readonly threshold: number = SPEECH_RMS_THRESHOLD) {}

  /**
   * One sample: the microphone's RMS for this interval, and whether the coach is
   * talking through the speakers right now. Returns whether this sample counted
   * as speech.
   */
  sample(rms: number, remotePlaying: boolean, elapsedMs: number = SAMPLE_MS): boolean {
    this.speaking = !remotePlaying && rms > this.threshold;
    if (this.speaking) this.ms += elapsedMs;
    return this.speaking;
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  get speakingMs(): number {
    return Math.round(this.ms);
  }
}

export interface LevelProbe {
  level(): number;
  stop(): void;
}

type AudioWindow = Window &
  typeof globalThis & { webkitAudioContext?: typeof AudioContext };

function audioContext(): AudioContext {
  const w = window as AudioWindow;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error("This browser cannot measure audio levels.");
  return new Ctor();
}

/** The current RMS level of a stream, for "is the coach talking" checks. */
export function createLevelProbe(stream: MediaStream): LevelProbe {
  const context = audioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);

  return {
    level() {
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (const value of buffer) sum += value * value;
      return Math.sqrt(sum / buffer.length);
    },
    stop() {
      source.disconnect();
      void context.close();
    },
  };
}

export interface SpeechMeterHandle {
  meter: SpeechMeter;
  stop(): void;
}

/**
 * Samples the microphone every 50 ms into a `SpeechMeter`. A clone of the stream
 * is used so muting the call does not stop the meter, and so stopping the meter
 * cannot stop the call's audio.
 */
export function attachSpeechMeter(
  stream: MediaStream,
  isRemotePlaying: () => boolean,
  sampleMs: number = SAMPLE_MS,
): SpeechMeterHandle {
  const meter = new SpeechMeter();
  const context = audioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);

  const handle = window.setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (const value of buffer) sum += value * value;
    meter.sample(Math.sqrt(sum / buffer.length), isRemotePlaying(), sampleMs);
  }, sampleMs);

  return {
    meter,
    stop() {
      window.clearInterval(handle);
      source.disconnect();
      void context.close();
    },
  };
}
