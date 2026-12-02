import { describe, expect, it } from "vitest";
import { matchProbability, requestPrompts, topicToSee } from "./visual";

const v = (...x: number[]) => {
  const a = new Float32Array(x);
  const n = Math.hypot(...x) || 1;
  return a.map((y) => y / n);
};

describe("topicToSee", () => {
  it("returns what to look for on screen", () => {
    expect(topicToSee({ topic: "cars", visual: true })).toBe("cars");
    expect(topicToSee({ topic: "  saving money " })).toBe("saving money");
  });
  it("ignores a mood, which is only in the words, and missing wishes", () => {
    expect(topicToSee({ topic: "a funny moment people laugh at", mood: true })).toBeNull();
    expect(topicToSee({})).toBeNull();
    expect(topicToSee(undefined)).toBeNull();
  });
});

describe("requestPrompts", () => {
  it("words the request three ways and tidies it", () => {
    expect(requestPrompts(" cars. ")).toEqual(["a photo of cars", "a video frame full of cars", "cars"]);
  });
});

describe("matchProbability", () => {
  const request = [v(1, 0, 0)];
  const other = [v(0, 1, 0), v(0, 0, 1)];
  it("is high for a frame that is closer to the request than to the other scenes", () => {
    expect(matchProbability(v(1, 0.1, 0), request, other)).toBeGreaterThan(0.9);
  });
  it("is low for a frame that looks like one of the other scenes", () => {
    expect(matchProbability(v(0.1, 1, 0), request, other)).toBeLessThan(0.05);
  });
  it("stays between 0 and 1", () => {
    const p = matchProbability(v(1, 1, 1), request, other);
    expect(p).toBeGreaterThanOrEqual(0);
    expect(p).toBeLessThanOrEqual(1);
  });
});
