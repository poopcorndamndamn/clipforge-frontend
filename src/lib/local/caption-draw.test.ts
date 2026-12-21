import { describe, expect, it } from "vitest";
import type { CaptionLine } from "../captions";
import { drawBoxedLine, drawKaraokeLine, drawMinimalLine } from "./render";

/** A canvas context that records what is drawn. Every character measures 10 px at any size, so positions are exact. */
function recorder() {
  const calls: { op: string; args: unknown[]; fill?: string; font?: string }[] = [];
  const state: Record<string, unknown> = { fillStyle: "#000", font: "", lineWidth: 0 };
  const rec = (op: string) => (...args: unknown[]) => void calls.push({ op, args, fill: String(state.fillStyle), font: String(state.font) });
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === "measureText") return (text: string) => ({ width: text.length * 10 });
      if (key in target) return target[key];
      return rec(key);
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as Parameters<typeof drawBoxedLine>[0], calls };
}

const words = [
  { t: "THIS", s: 1, e: 1.5 },
  { t: "CHANGED", s: 1.5, e: 2 },
  { t: "ALL", s: 2, e: 2.5 },
];
const line = (over: Partial<CaptionLine> = {}): CaptionLine => ({ start: 1, end: 2.5, mode: "active", glow: false, anim: "none", hl: "#FFD60A", scale: 1, words, ...over });

describe("drawBoxedLine", () => {
  const boxed = line({ box: "#22D3EE", box_ink: "#000000", outline: 1, weight: "heavy" });
  it("draws one rounded box, in the box colour, behind the spoken word", () => {
    const { ctx, calls } = recorder();
    drawBoxedLine(ctx, boxed, 1.7, 1080, 1920, 60, "bottom");
    const boxes = calls.filter((c) => c.op === "roundRect");
    expect(boxes).toHaveLength(1);
    const fills = calls.filter((c) => c.op === "fill");
    expect(fills[0]!.fill).toBe("#22D3EE");
  });
  it("puts the box exactly around the second word with the server's padding", () => {
    const { ctx, calls } = recorder();
    drawBoxedLine(ctx, boxed, 1.7, 1080, 1920, 60, "bottom");
    const [x, , w] = calls.find((c) => c.op === "roundRect")!.args as number[];
    // words are 40, 70, 30 px wide with 10 px gaps: 40+10+70+10+30 = 160 in total, centred on 1080 so the row starts at 460
    // (the font is 60 px at scale 1 on a 1080-wide frame with subtitle size 60, so the padding is 0.16 * 60)
    const pad = 0.16 * 60;
    expect(x).toBeCloseTo(460 + 40 + 10 - pad, 5);
    expect(w).toBeCloseTo(70 + 2 * pad, 5);
  });
  it("draws no box between words", () => {
    const { ctx, calls } = recorder();
    drawBoxedLine(ctx, boxed, 0.5, 1080, 1920, 60, "bottom");
    expect(calls.some((c) => c.op === "roundRect")).toBe(false);
  });
  it("writes the spoken word in the box's ink and the rest in white", () => {
    const { ctx, calls } = recorder();
    drawBoxedLine(ctx, boxed, 1.7, 1080, 1920, 60, "bottom");
    const text = calls.filter((c) => c.op === "fillText");
    expect(text.map((c) => [c.args[0], c.fill])).toEqual([["THIS", "#fff"], ["CHANGED", "#000000"], ["ALL", "#fff"]]);
  });
  it("keeps the words where they are as the box moves", () => {
    const at = (t: number) => {
      const { ctx, calls } = recorder();
      drawBoxedLine(ctx, boxed, t, 1080, 1920, 60, "bottom");
      return calls.filter((c) => c.op === "fillText").map((c) => c.args.slice(0, 3));
    };
    expect(at(1.2)).toEqual(at(2.2));
  });
});

describe("drawKaraokeLine", () => {
  const kara = line({ mode: "sweep", hl: "#22D3EE" });
  /** x and width of every clip rectangle: one per word that has started to fill. */
  const clips = (t: number) => {
    const { ctx, calls } = recorder();
    drawKaraokeLine(ctx, kara, t, 1080, 1920, 60, "bottom");
    return calls.filter((c) => c.op === "rect").map((c) => c.args as number[]);
  };
  it("fills nothing before the line is spoken, and shows every word in white", () => {
    const { ctx, calls } = recorder();
    drawKaraokeLine(ctx, kara, 0.9, 1080, 1920, 60, "bottom");
    expect(calls.filter((c) => c.op === "rect")).toHaveLength(0);
    expect(calls.filter((c) => c.op === "fillText").map((c) => c.args[0])).toEqual(["THIS", "CHANGED", "ALL"]);
  });
  it("widens the colour across the current word as time passes", () => {
    const widths = [1.55, 1.7, 1.95].map((t) => clips(t).at(-1)![2]!);
    expect(widths[0]!).toBeLessThan(widths[1]!);
    expect(widths[1]!).toBeLessThan(widths[2]!);
  });
  it("keeps spoken words filled", () => {
    expect(clips(1.7)).toHaveLength(2); // THIS (done) and CHANGED (in progress)
    expect(clips(2.6)).toHaveLength(3);
  });
  it("paints the colour with the line's highlight", () => {
    const { ctx, calls } = recorder();
    drawKaraokeLine(ctx, kara, 1.7, 1080, 1920, 60, "bottom");
    const painted = calls.filter((c) => c.op === "fillText" && c.fill === "#22D3EE");
    expect(painted.map((c) => c.args[0])).toEqual(["THIS", "CHANGED"]);
  });
  it("draws no box", () => {
    const { ctx, calls } = recorder();
    drawKaraokeLine(ctx, kara, 1.7, 1080, 1920, 60, "bottom");
    expect(calls.some((c) => c.op === "roundRect")).toBe(false);
  });
});

describe("drawMinimalLine", () => {
  const mini = line({ mode: "none", scale: 0.8, outline: 0.5, weight: "regular", words: [{ t: "this", s: 1, e: 1.5 }, { t: "works", s: 1.5, e: 2 }] });
  it("draws the text as given, in white, with a regular-weight font and no box or clip", () => {
    const { ctx, calls } = recorder();
    drawMinimalLine(ctx, mini, 1.2, 1080, 1920, 60, "bottom");
    const text = calls.filter((c) => c.op === "fillText");
    expect(text.map((c) => [c.args[0], c.fill])).toEqual([["this", "#fff"], ["works", "#fff"]]);
    expect(text[0]!.font).toMatch(/^400 /);
    expect(calls.some((c) => c.op === "roundRect" || c.op === "clip")).toBe(false);
  });
  it("is smaller than Boxed at the same subtitle size", () => {
    const size = (draw: typeof drawMinimalLine, l: CaptionLine) => {
      const { ctx, calls } = recorder();
      draw(ctx, l, 1.2, 1080, 1920, 60, "bottom");
      return Number(/(\d+)px/.exec(calls.find((c) => c.op === "fillText")!.font!)![1]);
    };
    expect(size(drawMinimalLine, mini)).toBeLessThan(size(drawBoxedLine, line({ box: "#FFD60A", scale: 1.2 })));
  });
  it("does not move or fade while a line is on screen", () => {
    const { ctx, calls } = recorder();
    drawMinimalLine(ctx, mini, 1.01, 1080, 1920, 60, "bottom");
    expect(calls.some((c) => c.op === "scale")).toBe(true); // the transform is always set, but at 1
    expect(calls.find((c) => c.op === "scale")!.args).toEqual([1, 1]);
  });
});
