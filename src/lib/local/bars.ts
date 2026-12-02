/**
 * Black bars baked into the footage itself (cinematic 2.39:1 YouTube videos are the common case). A 9:16 window cut from a
 * letterboxed frame would include the bars, so the real picture is found first and the window is cut from that.
 *
 * Only clear, steady bars count: a row or column is a bar only if every pixel in it is near black in EVERY sampled frame, the bars
 * are the same size on both sides, and the picture keeps at least 40% of the frame, so a dark night scene is never taken for bars.
 * Mirrors backend/app/services/render.py `detect_bars`.
 */
import type { Input } from "mediabunny";

/** The real picture as fractions of the frame. */
export interface Picture {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BLACK = 22; // brightest channel value still counted as black (video "black" is 16)
const SAMPLES = 6;
const LONG_SIDE = 320;

/** Leading and trailing black rows and columns of one RGBA frame. */
export function barSizes(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): { top: number; bottom: number; left: number; right: number } {
  const rowBlack = new Array<boolean>(h).fill(true);
  const colBlack = new Array<boolean>(w).fill(true);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.max(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) > BLACK) {
        rowBlack[y] = false;
        colBlack[x] = false;
      }
    }
  }
  const run = (flags: boolean[], fromEnd: boolean) => {
    let n = 0;
    for (let k = 0; k < flags.length; k++) {
      if (!flags[fromEnd ? flags.length - 1 - k : k]) break;
      n++;
    }
    return n;
  };
  return { top: run(rowBlack, false), bottom: run(rowBlack, true), left: run(colBlack, false), right: run(colBlack, true) };
}

/** The picture area that every frame agrees on, or null when there are no clear even bars. */
export function pictureFromBars(frames: { top: number; bottom: number; left: number; right: number }[], w: number, h: number): Picture | null {
  if (frames.length < 3) return null;
  const top = Math.min(...frames.map((f) => f.top));
  const bottom = Math.min(...frames.map((f) => f.bottom));
  const left = Math.min(...frames.map((f) => f.left));
  const right = Math.min(...frames.map((f) => f.right));
  if (top + bottom >= h || left + right >= w) return null; // an all-black frame
  const tol = Math.max(2, Math.round(Math.max(w, h) * 0.02));
  if (Math.abs(top - bottom) > tol || Math.abs(left - right) > tol) return null; // real letterbox bars are even on both sides
  const pw = w - left - right;
  const ph = h - top - bottom;
  if (pw * ph < 0.4 * w * h) return null;
  if (Math.max(left, right) < 0.03 * w && Math.max(top, bottom) < 0.03 * h) return null; // a sliver is not worth cropping
  return { x: left / w, y: top / h, w: pw / w, h: ph / h };
}

export async function detectBars(input: Input, startS: number, endS: number): Promise<Picture | null> {
  const track = await input.getPrimaryVideoTrack();
  if (!track) return null;
  const k = Math.min(1, LONG_SIDE / Math.max(track.displayWidth, track.displayHeight));
  const w = Math.max(16, Math.round(track.displayWidth * k));
  const h = Math.max(16, Math.round(track.displayHeight * k));
  const { CanvasSink } = await import("mediabunny");
  const sink = new CanvasSink(track, { width: w, height: h, fit: "fill" });
  const span = Math.max(endS - startS, 0.2);
  const times = Array.from({ length: SAMPLES }, (_, i) => Math.round((startS + (span * (i + 0.5)) / SAMPLES) * 1000) / 1000);
  const sizes: ReturnType<typeof barSizes>[] = [];
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (!frame) continue;
    const ctx = (frame.canvas as HTMLCanvasElement | OffscreenCanvas).getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    sizes.push(barSizes(ctx.getImageData(0, 0, w, h).data, w, h));
  }
  return pictureFromBars(sizes, w, h);
}
