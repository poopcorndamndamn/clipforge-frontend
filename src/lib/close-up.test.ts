import { describe, expect, it } from "vitest";
import { type CloseUpView, runCloseUp } from "./close-up";

/** A video that fires real events, a canvas that records draws, and a screen clock the test advances by hand. */
function setup(over: { paused?: boolean; readyState?: number } = {}) {
  const events = new EventTarget();
  let listeners = 0;
  const video = {
    videoWidth: 1920, videoHeight: 1080, currentTime: 0, paused: over.paused ?? true, readyState: over.readyState ?? 4,
    addEventListener: (type: string, fn: () => void) => { listeners++; events.addEventListener(type, fn); },
    removeEventListener: (type: string, fn: () => void) => { listeners--; events.removeEventListener(type, fn); },
  };
  const draws: number[][] = [];
  const fills: number[][] = [];
  const ctx = { fillStyle: "", drawImage: (_: unknown, ...n: number[]) => void draws.push(n), fillRect: (...n: number[]) => void fills.push(n) };
  const canvas = { width: 205, height: 205, getContext: () => ctx };
  const waiting = new Map<number, () => void>();
  let id = 0;
  const clock = { request: (cb: () => void) => (waiting.set(++id, cb), id), cancel: (n: number) => void waiting.delete(n) };
  const nextFrame = () => {
    const due = [...waiting.values()];
    waiting.clear();
    due.forEach((cb) => cb());
  };
  const run = (view: Partial<CloseUpView> = {}) =>
    runCloseUp(video as unknown as HTMLVideoElement, canvas as unknown as HTMLCanvasElement, { track: null, focusX: 0.5, focusY: 0.5, zoom: 1, aspect: 1, border: 0, ...view }, clock);
  return { video, draws, fills, waiting, nextFrame, run, fire: (type: string) => events.dispatchEvent(new Event(type)), listeners: () => listeners };
}

describe("runCloseUp", () => {
  it("draws the centred square of a wide frame once while paused, and leaves no loop running", () => {
    const s = setup();
    s.run();
    expect(s.draws).toEqual([[420, 0, 1080, 1080, 0, 0, 205, 205]]);
    expect(s.waiting.size).toBe(0);
  });
  it("skips drawing until the video has a frame, then draws when it loads", () => {
    const s = setup({ readyState: 1 });
    s.run();
    expect(s.draws).toHaveLength(0);
    s.video.readyState = 2;
    s.fire("loadeddata");
    expect(s.draws).toHaveLength(1);
  });
  it("follows the camera path frame by frame while playing", () => {
    const s = setup({ paused: false });
    s.run({ track: [[0, 0, 0.5], [2, 1, 0.5]] });
    s.video.currentTime = 1;
    s.nextFrame();
    s.video.currentTime = 2;
    s.nextFrame();
    expect(s.draws.map((d) => d[0])).toEqual([0, 420, 840]);
  });
  it("keeps one loop even if play fires twice, and stops it on pause", () => {
    const s = setup();
    s.run();
    s.fire("play");
    s.fire("play");
    expect(s.waiting.size).toBe(1);
    s.fire("pause");
    expect(s.waiting.size).toBe(0);
  });
  it("draws again after a seek while paused", () => {
    const s = setup();
    s.run();
    s.fire("seeked");
    expect(s.draws).toHaveLength(2);
  });
  it("cleans up completely: no frame pending, no listener left, no later draws", () => {
    const s = setup({ paused: false });
    const stop = s.run();
    stop();
    expect(s.waiting.size).toBe(0);
    expect(s.listeners()).toBe(0);
    const before = s.draws.length;
    s.fire("play");
    s.fire("seeked");
    expect(s.draws).toHaveLength(before);
  });
  it("draws the pip border over the picture's edge, in proportion", () => {
    const s = setup();
    s.run({ border: 4 / 410 });
    expect(s.fills).toEqual([[0, 0, 205, 2], [0, 203, 205, 2], [0, 0, 2, 205], [203, 0, 2, 205]]);
  });
});
