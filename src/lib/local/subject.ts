/**
 * Where the action is, worked out on the visitor's own device for videos that never leave it. This is the same arithmetic as
 * `backend/app/services/subject.py` (a golden test pins them together): a 64 x 36 thumbnail of each sampled frame becomes a
 * coarse 32 x 18 "interest" map from two cheap cues, what stands out (centre-surround contrast in brightness and colour) and what
 * moves (change since the previous sample, ignoring movement that affects the whole picture). Only that map (numbers, never
 * pictures) is sent to the API, which picks the crop from it, so on-device clips are framed exactly like server ones.
 */
export const TW = 64;
export const TH = 36;
export const GX = 32;
export const GY = 18;

const W_SAL = 0.45;
const W_MOT = 0.55;
const MOTION_FLOOR = 1.5;
const MOTION_MIN = 0.03;
const CUT_DIFF = 0.16;
const CUT_HIST = 0.4;

/** TH x TW x 3 floats (RGB, 0..1), row by row. */
export type Thumb = Float32Array;

/** RGBA pixels of a TW x TH canvas -> Thumb. */
export function thumbFromRgba(rgba: ArrayLike<number>): Thumb {
  const out = new Float32Array(TH * TW * 3);
  for (let i = 0, j = 0; i < TH * TW; i++, j += 3) {
    out[j] = rgba[i * 4]! / 255;
    out[j + 1] = rgba[i * 4 + 1]! / 255;
    out[j + 2] = rgba[i * 4 + 2]! / 255;
  }
  return out;
}

function luma(t: Thumb): Float32Array {
  const out = new Float32Array(TH * TW);
  for (let i = 0; i < TH * TW; i++) out[i] = 0.299 * t[i * 3]! + 0.587 * t[i * 3 + 1]! + 0.114 * t[i * 3 + 2]!;
  return out;
}

/** Mean over a (2k+1) x (2k+1) window, edges repeated. */
function box(a: Float32Array, k: number): Float32Array {
  const s = 2 * k + 1;
  const pw = TW + 2 * k;
  const ph = TH + 2 * k;
  // integral image of the edge-padded picture, with a leading row and column of zeros
  const integral = new Float64Array((pw + 1) * (ph + 1));
  for (let y = 0; y < ph; y++) {
    const sy = Math.min(TH - 1, Math.max(0, y - k));
    let row = 0;
    for (let x = 0; x < pw; x++) {
      const sx = Math.min(TW - 1, Math.max(0, x - k));
      row += a[sy * TW + sx]!;
      integral[(y + 1) * (pw + 1) + x + 1] = integral[y * (pw + 1) + x + 1]! + row;
    }
  }
  const out = new Float32Array(TH * TW);
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const sum = integral[(y + s) * (pw + 1) + x + s]! - integral[y * (pw + 1) + x + s]! - integral[(y + s) * (pw + 1) + x]! + integral[y * (pw + 1) + x]!;
      out[y * TW + x] = sum / (s * s);
    }
  }
  return out;
}

/** Linear-interpolated percentile (the same definition numpy uses). */
function percentile(a: Float32Array, p: number): number {
  const sorted = Float32Array.from(a).sort();
  const pos = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

function standsOut(t: Thumb): Float32Array {
  const lum = luma(t);
  const rg = new Float32Array(TH * TW);
  const by = new Float32Array(TH * TW);
  for (let i = 0; i < TH * TW; i++) {
    const r = t[i * 3]!;
    const g = t[i * 3 + 1]!;
    rg[i] = r - g;
    by[i] = t[i * 3 + 2]! - (r + g) / 2;
  }
  const sal = new Float32Array(TH * TW);
  for (const [w, c] of [[1.0, lum], [1.5, rg], [1.5, by]] as const) {
    const near = box(c, 1);
    const far = box(c, 8);
    for (let i = 0; i < sal.length; i++) sal[i] = sal[i]! + w * Math.abs(near[i]! - far[i]!);
  }
  const top = percentile(sal, 99.5);
  if (!(top > 1e-6)) return new Float32Array(TH * TW);
  return sal.map((v) => Math.min(1, Math.max(0, v / top)));
}

function moves(t: Thumb, prev: Thumb): Float32Array | null {
  const a = box(luma(t), 1);
  const b = box(luma(prev), 1);
  const d = new Float32Array(TH * TW);
  for (let i = 0; i < d.length; i++) d[i] = Math.abs(a[i]! - b[i]!);
  const median = percentile(d, 50);
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, d[i]! - MOTION_FLOOR * median);
  const top = percentile(d, 99);
  if (top < MOTION_MIN) return null;
  return d.map((v) => Math.min(1, Math.max(0, v / top)));
}

/** GY x GX map (row by row) in 0..1 of how interesting each part of the frame is. */
export function interestMap(t: Thumb, prev: Thumb | null): Float32Array {
  const sal = standsOut(t);
  const mot = prev ? moves(t, prev) : null;
  const out = new Float32Array(GX * GY);
  const by = TH / GY;
  const bx = TW / GX;
  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      let sum = 0;
      for (let y = 0; y < by; y++) {
        for (let x = 0; x < bx; x++) {
          const i = (gy * by + y) * TW + gx * bx + x;
          sum += mot ? W_SAL * sal[i]! + W_MOT * mot[i]! : sal[i]!;
        }
      }
      out[gy * GX + gx] = sum / (by * bx);
    }
  }
  return out;
}

/** The map as 0..255 integers (what is sent). */
export function toCells(map: Float32Array): number[] {
  return Array.from(map, (v) => Math.min(255, Math.max(0, Math.round(v * 255))));
}

/** 1.0 or more = the picture changed like a shot change (a big change in pixels AND in the brightness histogram). */
export function cutScore(t: Thumb, prev: Thumb): number {
  const a = luma(t);
  const b = luma(prev);
  let diff = 0;
  const ha = new Float64Array(16);
  const hb = new Float64Array(16);
  const bin = (v: number) => Math.min(15, Math.max(0, Math.floor(v * 16)));
  for (let i = 0; i < a.length; i++) {
    diff += Math.abs(a[i]! - b[i]!);
    ha[bin(a[i]!)]! += 1;
    hb[bin(b[i]!)]! += 1;
  }
  diff /= a.length;
  let hist = 0;
  for (let i = 0; i < 16; i++) hist += Math.abs(ha[i]! - hb[i]!) / a.length;
  hist /= 2;
  return Math.round(Math.min(diff / CUT_DIFF, hist / CUT_HIST) * 1000) / 1000;
}

