import { describe, expect, it } from "vitest";
import { GX, GY, TH, TW, type Thumb, cutScore, interestMap, toCells } from "./subject";

/** The same synthetic picture the backend's parity check uses (backend/tests/test_subject.py is built on the same maths). */
function frame(shift: number): Thumb {
  const out = new Float32Array(TH * TW * 3);
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const xs = x - shift;
      const i = (y * TW + x) * 3;
      out[i] = Math.min(1, Math.max(0, 0.3 + (0.4 * xs) / 63));
      out[i + 1] = Math.min(1, Math.max(0, 0.5 + 0.3 * Math.sin(y / 5)));
      // numpy's astype(int) truncates toward zero and % is non-negative; mirror both
      const prod = Math.trunc(xs) * y;
      out[i + 2] = Math.min(1, Math.max(0, 0.2 + (0.5 * (((prod % 7) + 7) % 7)) / 6));
    }
  }
  return out;
}

function square(cols: [number, number], base = 0.5): Thumb {
  const out = new Float32Array(TH * TW * 3).fill(base);
  for (let y = 8; y < 28; y++) {
    for (let x = cols[0]; x < cols[1]; x++) {
      const i = (y * TW + x) * 3;
      out[i] = 0.9;
      out[i + 1] = 0.1;
      out[i + 2] = 0.1;
    }
  }
  return out;
}

describe("interest map", () => {
  it("matches the server's arithmetic on a fixed picture (golden values from subject.py)", () => {
    const cells = toCells(interestMap(frame(5), frame(0)));
    expect(cells).toHaveLength(GX * GY);
    const sum = cells.reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - 78905)).toBeLessThan(78905 * 0.01);
    const sample = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432, 480, 528].map((i) => cells[i]!);
    const expected = [115, 78, 176, 206, 117, 89, 121, 144, 220, 147, 128, 85];
    sample.forEach((v, k) => expect(Math.abs(v - expected[k]!)).toBeLessThanOrEqual(3));
    const still = toCells(interestMap(frame(0), null)).reduce((a, b) => a + b, 0);
    expect(Math.abs(still - 72030)).toBeLessThan(72030 * 0.01);
  });

  it("puts the interest where the bright object is", () => {
    const left = toCells(interestMap(square([8, 16]), null));
    const sideSum = (from: number, to: number) => left.reduce((acc, v, i) => acc + (i % GX >= from && i % GX < to ? v : 0), 0);
    expect(sideSum(0, GX / 2)).toBeGreaterThan(sideSum(GX / 2, GX) * 3);
  });

  it("calls a shot change a cut but not a small pan", () => {
    expect(cutScore(frame(5), frame(0))).toBeLessThan(1);
    expect(cutScore(square([40, 50], 0.8), square([10, 20], 0.2))).toBeGreaterThanOrEqual(1);
  });
});
