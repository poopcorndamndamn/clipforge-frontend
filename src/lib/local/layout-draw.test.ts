import { describe, expect, it } from "vitest";
import { type BlurPad, type FrameSrc, drawBlurFit, drawPip, drawStack } from "./render";

type Call = { op: string; args: number[]; fill?: string; target?: string };

/** A context that records what is drawn on it. */
function recorder(name: string, calls: Call[]) {
  const state: Record<string, unknown> = { fillStyle: "#000", name };
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => void calls.push({ op: key, args: args.filter((a): a is number => typeof a === "number"), fill: String(state.fillStyle), target: name });
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return ctx as unknown as Parameters<typeof drawStack>[0];
}

/** A synthetic 1920 x 1080 frame that records where it is drawn and which part of it is cut out. */
function frame(calls: Call[], w = 1920, h = 1080): FrameSrc {
  return {
    w,
    h,
    drawTo: (t, dx, dy, dw, dh) => void calls.push({ op: "frame.drawTo", args: [dx, dy, dw, dh], target: (t as unknown as { name: string }).name }),
    crop: (t, sx, sy, sw, sh, dx, dy, dw, dh) => void calls.push({ op: "frame.crop", args: [sx, sy, sw, sh, dx, dy, dw, dh], target: (t as unknown as { name: string }).name }),
  };
}

function setup() {
  const calls: Call[] = [];
  const ctx = recorder("out", calls);
  const blur: BlurPad = { canvas: {} as CanvasImageSource, ctx: recorder("blur", calls), w: 90, h: 160 };
  return { calls, ctx, blur };
}

describe("stack layout on the canvas (1920x1080 source -> 1080x1920)", () => {
  it("paints the top panel black and fits the whole frame inside it, centred", () => {
    const { calls, ctx } = setup();
    drawStack(ctx, frame(calls), 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 1);
    expect(calls[0]).toMatchObject({ op: "fillRect", args: [0, 0, 1080, 608], fill: "#000" });
    const top = calls.find((c) => c.op === "frame.drawTo")!;
    expect(top.args).toEqual([0, 0, 1080, 608]);
  });
  it("fills the bottom panel with a crop of the panel's aspect at the focus", () => {
    const { calls, ctx } = setup();
    drawStack(ctx, frame(calls), 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 1);
    const [sx, sy, sw, sh, dx, dy, dw, dh] = calls.find((c) => c.op === "frame.crop")!.args;
    expect([dx, dy, dw, dh]).toEqual([0, 608, 1080, 1312]);
    expect(sw! / sh!).toBeCloseTo(1080 / 1312, 6);
    expect(sh).toBeCloseTo(1080, 6); // full height at zoom 1
    expect(sx! + sw! / 2).toBeCloseTo(960, 6); // centred
    expect(sy).toBeCloseTo(0, 6);
  });
  it("moves the bottom crop with the camera", () => {
    const at = (x: number) => {
      const { calls, ctx } = setup();
      drawStack(ctx, frame(calls), 1080, 1920, 1920, 1080, { x, y: 0.5 }, 1);
      return calls.find((c) => c.op === "frame.crop")!.args[0]!;
    };
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(1)).toBeGreaterThan(at(0.5));
    expect(at(0.5)).toBeGreaterThan(at(0));
  });
  it("zooms the bottom crop", () => {
    const { calls, ctx } = setup();
    drawStack(ctx, frame(calls), 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 2);
    expect(calls.find((c) => c.op === "frame.crop")!.args[3]).toBeCloseTo(540, 6);
  });
  it("uses the true picture shape even when the decoder hands over a resized frame", () => {
    const { calls, ctx } = setup();
    // the frame arrived as 960x540 but the video is 1920x1080: the window lands on the same part, as fractions
    drawStack(ctx, frame(calls, 960, 540), 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 1);
    const [, , sw, sh] = calls.find((c) => c.op === "frame.crop")!.args;
    expect(sh).toBeCloseTo(540, 6);
    expect(sw! / sh!).toBeCloseTo(1080 / 1312, 6);
  });
});

describe("pip layout on the canvas (1920x1080 source -> 1080x1920)", () => {
  it("draws blur_fit as the base, exactly as blur_fit mode does", () => {
    const a = setup();
    drawPip(a.ctx, frame(a.calls), a.blur, 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 1);
    const b = setup();
    drawBlurFit(b.ctx, frame(b.calls), b.blur, 1080, 1920, 1920, 1080);
    expect(a.calls.slice(0, b.calls.length)).toEqual(b.calls);
  });
  it("puts the close-up at (626, 972), 410 px square, with a 4 px white border over its edge", () => {
    const { calls, ctx, blur } = setup();
    drawPip(ctx, frame(calls), blur, 1080, 1920, 1920, 1080, { x: 0.5, y: 0.5 }, 1);
    const at = calls.findIndex((c) => c.op === "frame.crop");
    const [, , sw, sh, ...dest] = calls[at]!.args;
    expect(dest).toEqual([626, 972, 410, 410]);
    expect(sw! / sh!).toBeCloseTo(1, 6);
    const border = calls.slice(at + 1);
    expect(border.every((c) => c.op === "fillRect" && c.fill === "#fff")).toBe(true);
    expect(border.map((c) => c.args)).toEqual([
      [626, 972, 410, 4],
      [626, 1378, 410, 4],
      [626, 972, 4, 410],
      [1032, 972, 4, 410],
    ]);
  });
  it("moves the close-up with the camera", () => {
    const at = (x: number) => {
      const { calls, ctx, blur } = setup();
      drawPip(ctx, frame(calls), blur, 1080, 1920, 1920, 1080, { x, y: 0.5 }, 1);
      return calls.find((c) => c.op === "frame.crop")!.args[0]!;
    };
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(1)).toBeCloseTo(1920 - 1080, 6);
  });
});
