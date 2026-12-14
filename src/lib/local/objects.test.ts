import { describe, expect, it } from "vitest";
import { type FaceRow, type ObjectRow, MIN_PERSON_H, PERSON_WEIGHT, THING_WEIGHT, carryForward, headOf, liftGrid, withPeople } from "./objects";
import { GX, GY } from "./subject";

const person = (x: number, y: number, w: number, h: number, score = 0.9): ObjectRow => ["person", score, x, y, w, h];
const car = (x: number, y: number, w: number, h: number, score = 0.9): ObjectRow => ["car", score, x, y, w, h];

describe("headOf", () => {
  it("puts the head in the upper part of a standing person", () => {
    const [cx, cy, h, mouth] = headOf(person(0.4, 0.1, 0.1, 0.8));
    expect(cx).toBeCloseTo(0.45, 3);
    expect(cy).toBeGreaterThan(0.1);
    expect(cy).toBeLessThan(0.1 + 0.8 * 0.3);
    expect(h).toBeGreaterThan(0.1);
    expect(mouth).toBeNull();
  });

  it("makes the head bigger for a wide, cropped head-and-shoulders box", () => {
    const wide = headOf(person(0.2, 0.2, 0.6, 0.8));
    const thin = headOf(person(0.2, 0.2, 0.1, 0.8));
    expect(wide[2]).toBeGreaterThan(thin[2]);
    expect(wide[2]).toBeLessThanOrEqual(0.5 * 0.8 + 1e-9);
  });
});

describe("withPeople", () => {
  it("adds a stand-in face for a large person with no visible face", () => {
    const out = withPeople([], [person(0.3, 0.1, 0.3, 0.8)]);
    expect(out).toHaveLength(1);
    expect(out[0]![3]).toBeNull();
  });

  it("leaves a person alone when a real face is already inside their box", () => {
    const faces: FaceRow[] = [[0.45, 0.2, 0.15, 0.3]];
    expect(withPeople(faces, [person(0.3, 0.1, 0.3, 0.8)])).toEqual(faces);
  });

  it("ignores a face that belongs to someone else", () => {
    const faces: FaceRow[] = [[0.9, 0.2, 0.15, null]];
    expect(withPeople(faces, [person(0.1, 0.1, 0.2, 0.8)])).toHaveLength(2);
  });

  it("ignores people too small to follow, and things that are not people", () => {
    expect(withPeople([], [person(0.3, 0.1, 0.05, MIN_PERSON_H - 0.01), car(0.2, 0.5, 0.4, 0.4)])).toEqual([]);
  });

  it("never returns more faces than the server accepts", () => {
    const many = Array.from({ length: 20 }, (_, i) => person(i / 25, 0.05, 0.04, 0.9));
    expect(withPeople([], many).length).toBeLessThanOrEqual(12);
  });
});

describe("liftGrid", () => {
  const empty = () => new Array<number>(GX * GY).fill(0);

  it("lifts the cells inside a person's box and nothing outside it", () => {
    const out = liftGrid(empty(), [person(0.5, 0.5, 0.25, 0.5, 1)])!;
    const inside = (GY - 1) * GX + Math.floor(0.6 * GX);
    expect(out[inside]).toBe(PERSON_WEIGHT);
    expect(out[0]).toBe(0);
  });

  it("lifts things less than people, scaled by confidence", () => {
    const sure = liftGrid(empty(), [car(0, 0, 0.5, 0.5, 1)])!;
    const unsure = liftGrid(empty(), [car(0, 0, 0.5, 0.5, 0.55)])!;
    expect(sure[0]).toBe(THING_WEIGHT);
    expect(unsure[0]).toBeLessThan(sure[0]!);
    expect(unsure[0]).toBeGreaterThan(0);
  });

  it("never lowers a cell that was already brighter, and stays within 0..255", () => {
    const g = empty();
    g[0] = 250;
    const out = liftGrid(g, [person(0, 0, 0.2, 0.2, 1)])!;
    expect(out[0]).toBe(250);
    expect(Math.max(...out)).toBeLessThanOrEqual(255);
  });

  it("handles boxes that touch or pass the frame edge", () => {
    const out = liftGrid(empty(), [person(0.9, 0.9, 0.3, 0.3, 1), person(-0.1, -0.1, 0.3, 0.3, 1)])!;
    expect(out).toHaveLength(GX * GY);
    expect(out[GX * GY - 1]).toBe(PERSON_WEIGHT);
    expect(out[0]).toBe(PERSON_WEIGHT);
  });

  it("returns the map unchanged without boxes, and nothing without a map", () => {
    const g = empty();
    g[5] = 99;
    expect(liftGrid(g, [])).toEqual(g);
    expect(liftGrid(undefined, [person(0, 0, 1, 1)])).toBeUndefined();
  });

  it("does not touch the map it was given", () => {
    const g = empty();
    liftGrid(g, [person(0, 0, 1, 1, 1)]);
    expect(g.every((v) => v === 0)).toBe(true);
  });
});

describe("carryForward", () => {
  it("keeps the latest detection until the next one, and is null before the first", () => {
    const a = [person(0, 0, 0.5, 0.5)];
    const b = [car(0, 0, 0.5, 0.5)];
    expect(carryForward([undefined, a, undefined, undefined, b, undefined])).toEqual([null, a, a, a, b, b]);
  });
});
