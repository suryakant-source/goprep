import { describe, expect, it } from "vitest";
import { SPEECH_RMS_THRESHOLD, SpeechMeter } from "@/lib/realtime/speechMeter";

describe("SpeechMeter", () => {
  it("counts nothing while it is quiet", () => {
    const meter = new SpeechMeter();
    for (let i = 0; i < 20; i += 1) meter.sample(0.001, false);

    expect(meter.speakingMs).toBe(0);
    expect(meter.isSpeaking).toBe(false);
  });

  it("counts 50 ms for each sample above the threshold", () => {
    const meter = new SpeechMeter();
    for (let i = 0; i < 10; i += 1) meter.sample(0.2, false);

    expect(meter.speakingMs).toBe(500);
    expect(meter.isSpeaking).toBe(true);
  });

  it("does not count speech while the coach is talking", () => {
    const meter = new SpeechMeter();
    meter.sample(0.2, false); // 50 ms of the learner
    for (let i = 0; i < 5; i += 1) meter.sample(0.2, true); // coach through the speakers

    expect(meter.speakingMs).toBe(50);
    expect(meter.isSpeaking).toBe(false);
  });

  it("stops counting as soon as the level drops", () => {
    const meter = new SpeechMeter();
    meter.sample(0.2, false);
    meter.sample(SPEECH_RMS_THRESHOLD, false); // exactly at the threshold is not speech

    expect(meter.speakingMs).toBe(50);
  });

  it("takes a custom threshold for a noisy room", () => {
    const meter = new SpeechMeter(0.05);
    meter.sample(0.04, false);

    expect(meter.speakingMs).toBe(0);
  });
});
