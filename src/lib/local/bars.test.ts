import { describe, expect, it } from "vitest";
import { barSizes, pictureFromBars } from "./bars";

/** A w x h frame: picture of brightness `lum` inside black bars of the given sizes. */
function frame(w: number, h: number, bars: { top?: number; bottom?: number; left?: number; right?: number }, lum = 120) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = y >= (bars.top ?? 0) && y < h - (bars.bottom ?? 0) && x >= (bars.left ?? 0) && x < w - (bars.right ?? 0);
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = inside ? lum : 0;
      data[i + 3] = 255;
    }
  return data;
}

describe("barSizes", () => {
  it("measures letterbox bars", () => {
    expect(barSizes(frame(64, 36, { top: 5, bottom: 5 }), 64, 36)).toEqual({ top: 5, bottom: 5, left: 0, right: 0 });
  });
  it("sees pillarbox bars", () => {
    expect(barSizes(frame(64, 36, { left: 8, right: 8 }), 64, 36)).toMatchObject({ left: 8, right: 8, top: 0, bottom: 0 });
  });
});

describe("pictureFromBars", () => {
  const sizes = (b: { top?: number; bottom?: number; left?: number; right?: number }, n = 6) => Array.from({ length: n }, () => barSizes(frame(64, 36, b), 64, 36));
  it("returns the picture area for even bars in every frame", () => {
    const p = pictureFromBars(sizes({ top: 5, bottom: 5 }), 64, 36)!;
    expect(p.y).toBeCloseTo(5 / 36);
    expect(p.h).toBeCloseTo(26 / 36);
    expect(p.w).toBe(1);
  });
  it("ignores a frame without bars: the bars must be there all the time", () => {
    const mixed = [...sizes({ top: 5, bottom: 5 }, 5), barSizes(frame(64, 36, {}), 64, 36)];
    expect(pictureFromBars(mixed, 64, 36)).toBeNull();
  });
  it("ignores uneven bars (a dark scene), tiny slivers and too few frames", () => {
    expect(pictureFromBars(sizes({ top: 9, bottom: 1 }), 64, 36)).toBeNull();
    expect(pictureFromBars(sizes({ top: 1, bottom: 1 }), 64, 36)).toBeNull();
    expect(pictureFromBars(sizes({ top: 5, bottom: 5 }, 2), 64, 36)).toBeNull();
  });
  it("never keeps less than 40% of the frame", () => {
    expect(pictureFromBars(sizes({ top: 12, bottom: 12 }), 64, 36)).toBeNull();
  });
});
