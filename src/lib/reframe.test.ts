import { describe, expect, it } from "vitest";
import { cropFractions, focusFromPointer } from "./reframe";

describe("cropFractions", () => {
  it("9:16 from 16:9 keeps full height and ~31.6% of the width", () => {
    const f = cropFractions(1920, 1080, 9 / 16, 0.5, 0.5, 1);
    expect(f.h).toBeCloseTo(1, 5);
    expect(f.w).toBeCloseTo(607.5 / 1920, 3);
    expect(f.x).toBeCloseTo((1 - f.w) / 2, 5);
  });
  it("focus extremes stay inside the frame", () => {
    const left = cropFractions(1920, 1080, 9 / 16, 0, 0.5, 1);
    const right = cropFractions(1920, 1080, 9 / 16, 1, 0.5, 1);
    expect(left.x).toBe(0);
    expect(right.x + right.w).toBeCloseTo(1, 5);
  });
  it("zoom shrinks the window", () => {
    const a = cropFractions(1920, 1080, 9 / 16, 0.5, 0.5, 1);
    const b = cropFractions(1920, 1080, 9 / 16, 0.5, 0.5, 2);
    expect(b.w).toBeCloseTo(a.w / 2, 5);
    expect(b.h).toBeCloseTo(a.h / 2, 5);
  });
  it("same-aspect crop at zoom 1 is the whole frame", () => {
    const f = cropFractions(1280, 720, 16 / 9, 0.3, 0.7, 1);
    expect(f.w).toBeCloseTo(1, 5);
    expect(f.h).toBeCloseTo(1, 5);
  });
});

describe("focusFromPointer", () => {
  it("round-trips with cropFractions", () => {
    const frac = cropFractions(1920, 1080, 9 / 16, 0.5, 0.5, 1);
    const target = cropFractions(1920, 1080, 9 / 16, 0.8, 0.5, 1);
    const f = focusFromPointer(target.x + target.w / 2, 0.5, frac);
    expect(f.focus_x).toBeCloseTo(0.8, 5);
  });
  it("clamps and handles full-size windows", () => {
    expect(focusFromPointer(2, -1, { w: 0.3, h: 0.5 })).toEqual({ focus_x: 1, focus_y: 0 });
    expect(focusFromPointer(0.1, 0.1, { w: 1, h: 1 })).toEqual({ focus_x: 0.5, focus_y: 0.5 });
  });
});
