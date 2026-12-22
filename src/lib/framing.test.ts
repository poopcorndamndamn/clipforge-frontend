import { describe, expect, it } from "vitest";
import { activeTrack, focusAt } from "./framing";

const track = [
  [10, 0.2, 0.5],
  [12, 0.6, 0.5],
  [14, 0.6, 0.7],
] as const;

describe("focusAt", () => {
  it("interpolates between points and holds the ends", () => {
    expect(focusAt(track, 5)).toEqual({ x: 0.2, y: 0.5 });
    expect(focusAt(track, 99)).toEqual({ x: 0.6, y: 0.7 });
    expect(focusAt(track, 11).x).toBeCloseTo(0.4, 9);
    expect(focusAt(track, 13).y).toBeCloseTo(0.6, 9);
  });

  it("is centred when there is no path", () => {
    expect(focusAt([], 3)).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("activeTrack", () => {
  const follow = { mode: "follow" as const, track: [[0, 0.1, 0.5], [1, 0.2, 0.5]] };
  it("plays a following path in crop mode", () => {
    expect(activeTrack(follow, "crop", false)).toHaveLength(2);
  });
  it("plays the same path in the close-up of stack and pip", () => {
    expect(activeTrack(follow, "stack", false)).toHaveLength(2);
    expect(activeTrack(follow, "pip", false)).toHaveLength(2);
    expect(activeTrack(follow, "stack", true)).toBeNull();
  });
  it("stops following when the owner moves the crop, or the clip is fit-and-blur, or nobody was found", () => {
    expect(activeTrack(follow, "crop", true)).toBeNull();
    expect(activeTrack(follow, "blur_fit", false)).toBeNull();
    expect(activeTrack({ mode: "none", track: [] }, "crop", false)).toBeNull();
    expect(activeTrack({ mode: "static" }, "crop", false)).toBeNull();
    expect(activeTrack(null, "crop", false)).toBeNull();
  });
});
