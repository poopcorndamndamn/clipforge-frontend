import { describe, expect, it } from "vitest";
import { bedAt, gainAt, parseWav } from "./extras";

function wav(samples: number[][], sr: number): ArrayBuffer {
  const ch = samples.length;
  const frames = samples[0]!.length;
  const buf = new ArrayBuffer(44 + frames * ch * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 36 + frames * ch * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, frames * ch * 2, true);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      v.setInt16(o, Math.round(samples[c]![i]! * 32767), true);
      o += 2;
    }
  }
  return buf;
}

describe("extras", () => {
  it("reads a stereo 16-bit WAV exactly", () => {
    const bed = parseWav(wav([[0, 0.5, -0.5, 1], [0.25, -0.25, 0, -1]], 48000));
    expect(bed.sr).toBe(48000);
    expect(bed.channels).toHaveLength(2);
    expect(bed.channels[0]![1]).toBeCloseTo(0.5, 3);
    expect(bed.channels[1]![3]).toBeCloseTo(-1, 3);
  });

  it("refuses things that are not WAV", () => {
    expect(() => parseWav(new ArrayBuffer(100))).toThrow();
  });

  it("looks up the bed by time and clamps channels", () => {
    const bed = parseWav(wav([[0, 0.5, 0, 0], [0, -0.5, 0, 0]], 4));
    expect(bedAt(bed, 0, 0.25)).toBeCloseTo(0.5, 3);
    expect(bedAt(bed, 5, 0.25)).toBeCloseTo(-0.5, 3); // asking for more channels than exist uses the last one
    expect(bedAt(bed, 0, 99)).toBe(0);
  });

  it("turns the original voice down inside windows only", () => {
    const duck: [number, number, number][] = [[2, 4, 0.25]];
    expect(gainAt(duck, 1.9)).toBe(1);
    expect(gainAt(duck, 2.0)).toBe(0.25);
    expect(gainAt(duck, 4.0)).toBe(1);
  });
});
