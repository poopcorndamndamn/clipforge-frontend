import { describe, expect, it } from "vitest";
import { Resampler16k, SilenceTracker, WHISPER_RATE, mixToMono, quietestCut, rmsDb } from "./audio";

const tone = (seconds: number, rate: number, amp = 0.5, hz = 220) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));

describe("mixToMono", () => {
  it("averages channels and passes mono through", () => {
    const mono = new Float32Array([0.2, 0.4]);
    expect(mixToMono([mono])).toBe(mono);
    expect(Array.from(mixToMono([new Float32Array([1, 0]), new Float32Array([0, 1])]))).toEqual([0.5, 0.5]);
  });
});

describe("Resampler16k", () => {
  it("turns 48 kHz into 16 kHz with the right length and keeps the level", () => {
    const out = new Resampler16k(48000).push(tone(2, 48000));
    expect(Math.abs(out.length - 2 * WHISPER_RATE)).toBeLessThanOrEqual(1);
    expect(rmsDb(out)).toBeGreaterThan(-11); // a 0.5 amplitude sine is about -9 dBFS
    expect(rmsDb(out)).toBeLessThan(-7);
  });

  it("handles 44.1 kHz and is stable when fed in small pieces", () => {
    const whole = new Resampler16k(44100).push(tone(1, 44100));
    const rs = new Resampler16k(44100);
    const input = tone(1, 44100);
    const parts: number[] = [];
    for (let i = 0; i < input.length; i += 1000) parts.push(...rs.push(input.subarray(i, i + 1000)));
    expect(Math.abs(parts.length - whole.length)).toBeLessThanOrEqual(1);
    expect(Math.abs(parts[500]! - whole[500]!)).toBeLessThan(1e-4);
  });

  it("returns 16 kHz input untouched", () => {
    const x = tone(0.5, 16000);
    expect(new Resampler16k(16000).push(x)).toBe(x);
  });
});

describe("SilenceTracker", () => {
  it("finds quiet stretches of at least 0.6 s and applies the offset", () => {
    const speech = tone(2, WHISPER_RATE, 0.3);
    const quiet = new Float32Array(Math.round(1.5 * WHISPER_RATE));
    const blip = new Float32Array(Math.round(0.3 * WHISPER_RATE)); // too short to count
    const t = new SilenceTracker(10);
    t.push(speech);
    t.push(quiet);
    t.push(speech);
    t.push(blip);
    t.push(speech);
    expect(t.finish()).toEqual([[12, 13.5]]);
  });

  it("closes a silence that runs to the end of the audio", () => {
    const t = new SilenceTracker();
    t.push(tone(1, WHISPER_RATE, 0.3));
    t.push(new Float32Array(WHISPER_RATE));
    expect(t.finish()).toEqual([[1, 2]]);
  });
});

describe("quietestCut", () => {
  it("cuts inside the quiet gap, not through speech", () => {
    const a = tone(10, WHISPER_RATE, 0.4);
    const gap = new Float32Array(Math.round(0.6 * WHISPER_RATE));
    const b = tone(10, WHISPER_RATE, 0.4);
    const all = new Float32Array(a.length + gap.length + b.length);
    all.set(a, 0);
    all.set(gap, a.length);
    all.set(b, a.length + gap.length);
    const cut = quietestCut(all, 8, 12) / WHISPER_RATE;
    expect(cut).toBeGreaterThan(10.0);
    expect(cut).toBeLessThan(10.6);
  });
});
