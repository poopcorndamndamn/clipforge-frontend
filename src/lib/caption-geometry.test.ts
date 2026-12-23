import { describe, expect, it } from "vitest";
import {
  activeIndex,
  BOX,
  boxRect,
  boxColorOf,
  boxInkOf,
  captionTop,
  layoutWords,
  lineVariant,
  sweepFractions,
  variantMetrics,
} from "./caption-geometry";
import type { CaptionLine } from "./captions";

function line(over: Partial<CaptionLine> = {}): CaptionLine {
  return {
    start: 1,
    end: 2.6,
    mode: "active",
    glow: false,
    anim: "none",
    hl: "#FFD60A",
    scale: 1,
    words: [
      { t: "this", s: 1, e: 1.4 },
      { t: "changed", s: 1.4, e: 2 },
      { t: "everything", s: 2, e: 2.6 },
    ],
    ...over,
  };
}

// A fake ruler: every character is 10 px wide, so layouts are exact numbers.
const ruler = (text: string) => text.length * 10;
const place = (words: string[], maxW: number) =>
  layoutWords(words, ruler, { W: 1000, maxW, space: 10, lineHeight: 100, baseline: 80 });

describe("lineVariant", () => {
  it("trusts the style name first", () => {
    expect(lineVariant(line(), "boxed")).toBe("boxed");
    expect(lineVariant(line(), "karaoke")).toBe("karaoke");
    expect(lineVariant(line(), "minimal")).toBe("minimal");
  });
  it("reads the server's own fields when the style name is unknown", () => {
    expect(lineVariant(line({ box: "#FFD60A" }))).toBe("boxed");
    expect(lineVariant(line({ mode: "sweep" }))).toBe("karaoke");
  });
  it("does not mistake a line with no box for Boxed", () => {
    expect(lineVariant(line({ box: null }))).toBe("standard");
  });
  it("leaves the five older looks alone", () => {
    expect(lineVariant(line(), "viral")).toBe("standard");
    expect(lineVariant(line({ mode: "keywords" }), "neon")).toBe("standard");
    expect(lineVariant(line())).toBe("standard");
  });
});

describe("activeIndex", () => {
  it("finds the spoken word and none between words", () => {
    expect(activeIndex(line(), 1.5)).toBe(1);
    expect(activeIndex(line(), 0.5)).toBe(-1);
    expect(activeIndex(line(), 2.6)).toBe(-1);
  });
  it("skips emoji words", () => {
    const l = line({ words: [{ t: "fire", s: 0, e: 1 }, { t: "x", s: 0.5, e: 1, emoji: true }] });
    expect(activeIndex(l, 0.7)).toBe(0);
  });
});

describe("sweepFractions", () => {
  const l = line({ mode: "sweep" });
  it("is empty before the line is spoken and full after", () => {
    expect(sweepFractions(l, 0.9)).toEqual([0, 0, 0]);
    expect(sweepFractions(l, 3)).toEqual([1, 1, 1]);
  });
  it("fills the spoken words and sweeps through the current one", () => {
    const f = sweepFractions(l, 1.7); // halfway through "changed" (1.4 to 2)
    expect(f[0]).toBe(1);
    expect(f[1]).toBeCloseTo(0.5, 5);
    expect(f[2]).toBe(0);
  });
  it("is monotonic in time for every word", () => {
    let prev = [0, 0, 0];
    for (let t = 0.8; t < 2.8; t += 0.05) {
      const f = sweepFractions(l, t);
      f.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(prev[i]!));
      prev = f;
    }
  });
  it("does not divide by zero on a word with no length", () => {
    const f = sweepFractions(line({ words: [{ t: "hm", s: 1, e: 1 }] }), 1);
    expect(f).toEqual([1]);
  });
  it("lights an emoji once the word before it is done", () => {
    const f = sweepFractions(line({ words: [{ t: "money", s: 1, e: 1.5 }, { t: "x", s: 1.5, e: 1.5, emoji: true }] }), 1.2);
    expect(f[1]).toBe(0);
    expect(sweepFractions(line({ words: [{ t: "money", s: 1, e: 1.5 }, { t: "x", s: 1.5, e: 1.5, emoji: true }] }), 1.6)[1]).toBe(1);
  });
});

describe("layoutWords", () => {
  it("centres a single row on the frame", () => {
    const out = place(["ab", "cd"], 900); // widths 20 + gap 10 + 20 = 50
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]!.width).toBe(50);
    expect(out.rows[0]!.words[0]!.x).toBe(475);
    expect(out.rows[0]!.words[1]!.x).toBe(505);
  });
  it("wraps when a row would pass the limit", () => {
    const out = place(["aaaa", "bbbb", "cccc"], 100); // 40 + 10 + 40 = 90 fits; adding 40 more does not
    expect(out.rows.map((r) => r.words.map((w) => w.text))).toEqual([["aaaa", "bbbb"], ["cccc"]]);
    expect(out.block).toBe(200);
  });
  it("keeps one over-long word on its own row instead of looping", () => {
    const out = place(["abcdefghijklmnop"], 50);
    expect(out.rows).toHaveLength(1);
  });
  it("stacks rows by line height and places baselines", () => {
    const out = place(["aaaa", "bbbb", "cccc"], 100);
    expect(out.rows[0]!.baseline).toBe(80);
    expect(out.rows[1]!.baseline).toBe(180);
  });
  it("keeps the original word index so highlights stay on the right word", () => {
    const out = place(["aaaa", "bbbb", "cccc"], 100);
    expect(out.rows[1]!.words[0]!.index).toBe(2);
  });
  it("returns no rows for no words", () => {
    expect(place([], 100).rows).toEqual([]);
  });
});

describe("boxRect", () => {
  const layout = place(["ab", "cd"], 900);
  it("wraps the word with padding on every side", () => {
    const r = boxRect(layout, 1, { px: 100, top: 400, padX: 0.2, padTop: 0.8, height: 1.0 })!;
    expect(r.x).toBe(505 - 20);
    expect(r.w).toBe(20 + 40);
    expect(r.y).toBe(400 + 80 - 80); // baseline 80 minus padTop 0.8 * px
    expect(r.h).toBe(100);
  });
  it("returns null for a word that is not there", () => {
    expect(boxRect(layout, -1, { px: 100, top: 0, padX: 0.2, padTop: 0.8, height: 1 })).toBeNull();
    expect(boxRect(layout, 5, { px: 100, top: 0, padX: 0.2, padTop: 0.8, height: 1 })).toBeNull();
  });
  it("follows a word onto the second row", () => {
    const wrapped = place(["aaaa", "bbbb", "cccc"], 100);
    const r = boxRect(wrapped, 2, { px: 100, top: 0, padX: 0.1, padTop: 0.8, height: 1 })!;
    expect(r.y).toBe(180 - 80);
  });
});

describe("boxColorOf", () => {
  it("uses the server's box colour, then the highlight", () => {
    expect(boxColorOf(line({ box: "#22D3EE" }))).toBe("#22D3EE");
    expect(boxColorOf(line({ box: null }))).toBe("#FFD60A");
    expect(boxColorOf(line())).toBe("#FFD60A");
  });
});

describe("boxInkOf", () => {
  it("uses the server's ink when it sends one", () => {
    expect(boxInkOf(line({ box: "#FFD60A", box_ink: "#000000" }))).toBe("#000000");
  });
  it("works the ink out itself otherwise: dark text on light boxes, white on dark", () => {
    expect(boxInkOf(line({ box: "#FFD60A" }))).toBe("#0B0B0B");
    expect(boxInkOf(line({ box: "#1E3A8A" }))).toBe("#FFFFFF");
  });
});

describe("captionTop", () => {
  it("keeps the bottom fifth of a vertical video clear", () => {
    expect(captionTop(1920, 1080, 200, "bottom")).toBeCloseTo(1920 * 0.8 - 200, 5);
  });
  it("uses the lower margin on wide video", () => {
    expect(captionTop(1080, 1920, 100, "bottom")).toBeCloseTo(1080 * 0.91 - 100, 5);
  });
  it("supports top and middle", () => {
    expect(captionTop(1920, 1080, 200, "top")).toBeCloseTo(1920 * 0.12, 5);
    expect(captionTop(1920, 1080, 200, "middle")).toBeCloseTo(860, 5);
  });
});

describe("variantMetrics", () => {
  const m = (v: Parameters<typeof variantMetrics>[0], size = 60, W = 1080, scale = 1, extra: Parameters<typeof variantMetrics>[4] = {}) => variantMetrics(v, size, W, scale, extra);
  it("makes minimal the smallest look at the same subtitle size and the server's scales", () => {
    expect(m("minimal", 60, 1080, 0.8).px).toBeLessThan(m("karaoke", 60, 1080, 1).px);
    expect(m("minimal", 60, 1080, 0.8).px).toBeLessThan(m("boxed", 60, 1080, 1.2).px);
  });
  it("scales with the frame width", () => {
    expect(m("boxed", 60, 2160).px).toBe(m("boxed", 60, 1080).px * 2);
  });
  it("never goes below a readable floor", () => {
    expect(m("minimal", 1, 200, 0.5).px).toBeGreaterThanOrEqual(12);
  });
  it("draws minimal in the regular weight with a thin outline, the heavy looks in black weight", () => {
    expect(m("minimal", 60, 1080, 0.8, { weight: "regular", outline: 0.5 }).weight).toBe(400);
    expect(m("boxed").weight).toBe(900);
    expect(m("karaoke").weight).toBe(900);
    expect(m("minimal", 60, 1080, 0.8, { outline: 0.5 }).strokeEm).toBeLessThan(m("karaoke").strokeEm);
    expect(m("minimal", 60, 1080, 0.8, { outline: 0.5 }).strokeEm).toBeGreaterThan(0);
  });
  it("follows the line's outline multiplier, and zero draws none", () => {
    expect(m("boxed", 60, 1080, 1, { outline: 2 }).strokeEm).toBeCloseTo(m("boxed").strokeEm * 2, 5);
    expect(m("boxed", 60, 1080, 1, { outline: 0 }).strokeEm).toBe(0);
  });
  it("makes rows tall enough to hold the box with room to spare", () => {
    expect(m("boxed").lineEm).toBeGreaterThanOrEqual(BOX.height);
  });
});

describe("BOX", () => {
  it("pads about 0.16 em on every side of the glyphs, as the server's ASS box does", () => {
    expect(BOX.padX).toBeCloseTo(0.16, 5);
  });
});
