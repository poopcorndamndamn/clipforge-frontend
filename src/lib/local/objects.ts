/**
 * What the object finder (people, cars, phones…) adds to the framing plan. Everything here is plain arithmetic on numbers, so it
 * runs anywhere and is covered by unit tests; the model itself lives in /local/object.worker.js.
 *
 * Two things come out of the boxes:
 *  - a person whose face cannot be seen (back turned, face too small, a wide shot) still gets a stand-in "face" at the head
 *    of their box, so the camera has someone to follow;
 *  - the 32 x 18 "where is the action" map is lifted wherever a person or a thing stands, so with nobody speaking the camera
 *    prefers real subjects over a bright patch of sky.
 */
import { GX as GRID_W, GY as GRID_H } from "./subject";

/** One detected thing: label, confidence, then left, top, width and height as fractions of the frame. */
export type ObjectRow = [string, number, number, number, number, number];
/** One face: centre x, centre y, height (fractions of the frame) and mouth opening (null when not measured). */
export type FaceRow = [number, number, number, number | null];

/** Smaller than this (as a share of the frame height) a person is too far away to be worth following. */
export const MIN_PERSON_H = 0.22;
/** Cells inside a person's box are lifted to at least this much (0..255); things that are not people get less. */
export const PERSON_WEIGHT = 170;
export const THING_WEIGHT = 120;
const MAX_FACES = 12;

/** Things that are people for framing purposes. */
const isPerson = (label: string) => label === "person";

/** The head of a person from their body box: the top of the box, a little in, about a fifth of its height. */
export function headOf(box: ObjectRow): FaceRow {
  const [, , x, y, w, h] = box;
  const headH = Math.min(0.5 * h, Math.max(0.16 * h, 0.5 * w)); // a seated, cropped body is mostly head and shoulders: a bigger share
  return [round(x + w / 2), round(y + 0.12 * h + headH / 2), round(headH), null];
}

/** True when some real face sits in the upper part of this person's box (so no stand-in is needed). */
function hasFace(faces: readonly FaceRow[], person: ObjectRow): boolean {
  const [, , x, y, w, h] = person;
  return faces.some(([cx, cy]) => cx >= x && cx <= x + w && cy >= y && cy <= y + 0.6 * h);
}

/** The faces of a sample plus a stand-in for every large person with no visible face. Never more than the server accepts. */
export function withPeople(faces: readonly FaceRow[], objects: readonly ObjectRow[]): FaceRow[] {
  const out = [...faces];
  for (const o of objects) {
    if (out.length >= MAX_FACES) break;
    if (!isPerson(o[0]) || o[5] < MIN_PERSON_H || hasFace(faces, o)) continue;
    out.push(headOf(o));
  }
  return out;
}

/** The action map with people and things lifted: a cell inside a box becomes at least that box's weight. */
export function liftGrid(grid: readonly number[] | undefined, objects: readonly ObjectRow[]): number[] | undefined {
  if (!grid || grid.length !== GRID_W * GRID_H || objects.length === 0) return grid ? [...grid] : undefined;
  const out = [...grid];
  for (const [label, score, x, y, w, h] of objects) {
    const weight = Math.round((isPerson(label) ? PERSON_WEIGHT : THING_WEIGHT) * Math.min(1, 0.5 + score / 2));
    const x0 = Math.max(0, Math.floor(x * GRID_W));
    const x1 = Math.min(GRID_W - 1, Math.floor((x + w) * GRID_W));
    const y0 = Math.max(0, Math.floor(y * GRID_H));
    const y1 = Math.min(GRID_H - 1, Math.floor((y + h) * GRID_H));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * GRID_W + cx;
        out[i] = Math.max(out[i] ?? 0, weight);
      }
    }
  }
  return out;
}

/** For every sample time, the most recent detection at or before it (null before the first one): objects hardly move in a second. */
export function carryForward(found: readonly (ObjectRow[] | undefined)[]): (ObjectRow[] | null)[] {
  let last: ObjectRow[] | null = null;
  return found.map((rows) => {
    if (rows) last = rows;
    return last;
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;
