import { describe, expect, it } from "vitest";
import {
  COVER_ASPECTS,
  type Candidate,
  type Measure,
  analyzeFrame,
  aspectInfo,
  balancedWrap,
  bestCandidate,
  candidateTimes,
  contrastRatio,
  coverCrop,
  coverFileName,
  defaultHook,
  drawCover,
  emphasisIndex,
  exposureScore,
  faceScore,
  fitHook,
  hookLayout,
  hookWords,
  lumaOf,
  mainFace,
  normalizeHex,
  parseHex,
  readableInk,
  scoreCandidates,
  sharpness,
  trimHook,
  wrapWords,
} from "./cover";

// Every character is half a font size wide: predictable, and enough to test the line breaking.
const measure: Measure = (text, px) => text.length * px * 0.5;

describe("candidateTimes", () => {
  it("gives the requested count, inside the clip, in order", () => {
    const t = candidateTimes(10, 40, 12);
    expect(t).toHaveLength(12);
    expect(t[0]!).toBeGreaterThan(10);
    expect(t[11]!).toBeLessThan(40);
    expect([...t].sort((a, b) => a - b)).toEqual(t);
  });

  it("leaves out the first and last few percent (cuts and fades)", () => {
    const t = candidateTimes(0, 100, 10);
    expect(t[0]!).toBeGreaterThan(5);
    expect(t[9]!).toBeLessThan(95);
  });

  it("spaces the frames evenly", () => {
    const t = candidateTimes(0, 60, 6);
    const gaps = t.slice(1).map((x, i) => x - t[i]!);
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0]!, 2);
  });

  it("falls back to the middle for a clip under a second", () => {
    expect(candidateTimes(5, 5.4, 12)).toEqual([5.2]);
    expect(candidateTimes(5, 5, 12)).toEqual([5]);
  });
});

describe("frame statistics", () => {
  const W = 16;
  const H = 16;
  const flat = new Uint8ClampedArray(W * H * 4).fill(128);
  const checker = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = (x + y) % 2 === 0 ? 255 : 0;
      checker.set([v, v, v, 255], (y * W + x) * 4);
    }
  }
  // the same checkerboard softened by averaging each pixel with its neighbours
  const soft = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = (x + y) % 2 === 0 ? 150 : 105;
      soft.set([v, v, v, 255], (y * W + x) * 4);
    }
  }

  it("a flat picture has no sharpness, a crisp one a lot, a soft one in between", () => {
    const a = analyzeFrame(flat, W, H).sharp;
    const b = analyzeFrame(checker, W, H).sharp;
    const c = analyzeFrame(soft, W, H).sharp;
    expect(a).toBe(0);
    expect(c).toBeGreaterThan(a);
    expect(b).toBeGreaterThan(c);
  });

  it("measures brightness 0..1", () => {
    expect(analyzeFrame(flat, W, H).luma).toBeCloseTo(128 / 255, 2);
    expect(analyzeFrame(new Uint8ClampedArray(W * H * 4).fill(0), W, H).luma).toBe(0);
  });

  it("handles frames too small for an edge filter", () => {
    expect(sharpness(new Uint8Array(4), 2, 2)).toBe(0);
  });

  it("weights green most when converting to grey", () => {
    const g = lumaOf([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255], 3, 1);
    expect(g[1]!).toBeGreaterThan(g[0]!);
    expect(g[0]!).toBeGreaterThan(g[2]!);
  });
});

describe("exposureScore", () => {
  it("is 1 for normal light and 0 for black and blown-out frames", () => {
    expect(exposureScore(0.5)).toBe(1);
    expect(exposureScore(0)).toBe(0);
    expect(exposureScore(0.05)).toBe(0);
    expect(exposureScore(0.97)).toBe(0);
  });

  it("ramps in between", () => {
    expect(exposureScore(0.15)).toBeGreaterThan(0);
    expect(exposureScore(0.15)).toBeLessThan(1);
    expect(exposureScore(0.85)).toBeGreaterThan(0);
    expect(exposureScore(0.85)).toBeLessThan(1);
  });
});

describe("faceScore", () => {
  it("is 0 with no face", () => {
    expect(faceScore([])).toBe(0);
  });

  it("likes a clear, mid-sized face more than a tiny one", () => {
    expect(faceScore([[0.5, 0.4, 0.3, 0.1]])).toBe(1);
    expect(faceScore([[0.5, 0.4, 0.06, null]])).toBeLessThan(0.4);
  });

  it("marks down a face that is cut off, too close, or mid-word", () => {
    const clean = faceScore([[0.5, 0.4, 0.3, 0.1]]);
    expect(faceScore([[0.97, 0.4, 0.3, 0.1]])).toBeLessThan(clean);
    expect(faceScore([[0.5, 0.45, 0.9, 0.1]])).toBeLessThan(clean);
    expect(faceScore([[0.5, 0.4, 0.3, 0.7]])).toBeLessThan(clean);
  });

  it("uses the best face when there are several", () => {
    expect(faceScore([[0.2, 0.4, 0.05, null], [0.6, 0.4, 0.3, 0.1]])).toBe(1);
  });
});

describe("choosing the best frame", () => {
  const face: Candidate["faces"] = [[0.5, 0.4, 0.3, 0.1]];
  const cands: Candidate[] = [
    { t: 1, sharp: 900, luma: 0.5, faces: [] }, // crisp, nobody in it
    { t: 2, sharp: 700, luma: 0.5, faces: face }, // crisp enough, a clear face
    { t: 3, sharp: 20, luma: 0.5, faces: face }, // a face, but blurred
    { t: 4, sharp: 1000, luma: 0.02, faces: face }, // black
  ];

  it("prefers a sharp frame with a face", () => {
    expect(bestCandidate(cands, true)).toBe(1);
  });

  it("never picks a black frame, whatever its sharpness", () => {
    expect(scoreCandidates(cands, true)[3]).toBe(0);
    expect(scoreCandidates(cands, false)[3]).toBe(0);
  });

  it("falls back to sharpness alone when no face finder ran", () => {
    expect(bestCandidate(cands, false)).toBe(0);
  });

  it("returns -1 for no candidates and the earliest on a tie", () => {
    expect(bestCandidate([], true)).toBe(-1);
    const twins: Candidate[] = [
      { t: 1, sharp: 500, luma: 0.5, faces: face },
      { t: 2, sharp: 500, luma: 0.5, faces: face },
    ];
    expect(bestCandidate(twins, true)).toBe(0);
  });

  it("scores stay between 0 and 1", () => {
    for (const s of scoreCandidates(cands, true)) {
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
});

describe("coverCrop", () => {
  it("is the centred crop for the shape when nothing else is known", () => {
    const r = coverCrop(1920, 1080, 9 / 16);
    expect(r.h).toBeCloseTo(1080);
    expect(r.w).toBeCloseTo(607.5);
    expect(r.x).toBeCloseTo((1920 - 607.5) / 2);
    expect(r.y).toBe(0);
  });

  it("follows the clip's own focus and zoom", () => {
    const left = coverCrop(1920, 1080, 9 / 16, { focusX: 0 });
    const right = coverCrop(1920, 1080, 9 / 16, { focusX: 1 });
    expect(left.x).toBe(0);
    expect(right.x + right.w).toBeCloseTo(1920);
    const zoomed = coverCrop(1920, 1080, 9 / 16, { zoom: 2 });
    expect(zoomed.h).toBeCloseTo(540);
  });

  it("puts a face at the target spot and keeps the crop inside the frame", () => {
    const face = [0.7, 0.35, 0.3, null] as const;
    const r = coverCrop(1920, 1080, 9 / 16, { face: [...face] });
    expect((face[0] * 1920 - r.x) / r.w).toBeCloseTo(0.5, 2);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(1920 + 1e-6);
    expect(r.y + r.h).toBeLessThanOrEqual(1080 + 1e-6);
  });

  it("clamps a face near the edge instead of leaving the picture", () => {
    const r = coverCrop(1920, 1080, 9 / 16, { face: [0.02, 0.4, 0.3, null] });
    expect(r.x).toBe(0);
    const r2 = coverCrop(1920, 1080, 9 / 16, { face: [0.99, 0.4, 0.3, null] });
    expect(r2.x + r2.w).toBeCloseTo(1920);
  });

  it("zooms in on a small face in a wide shot, but not on a big one", () => {
    const small = coverCrop(1920, 1080, 9 / 16, { face: [0.5, 0.4, 0.1, null] });
    const big = coverCrop(1920, 1080, 9 / 16, { face: [0.5, 0.4, 0.4, null] });
    expect(small.h).toBeLessThan(1080);
    expect(big.h).toBeCloseTo(1080);
  });

  it("never zooms past 2x on a face", () => {
    const tiny = coverCrop(1920, 1080, 1, { face: [0.5, 0.4, 0.01, null] });
    expect(tiny.h).toBeGreaterThanOrEqual(540 - 1e-6);
  });

  it("keeps the requested shape", () => {
    for (const a of COVER_ASPECTS) {
      const r = coverCrop(1920, 1080, a.ratio, { face: [0.4, 0.4, 0.15, null] });
      expect(r.w / r.h).toBeCloseTo(a.ratio, 3);
    }
  });

  it("works for a portrait source too", () => {
    const r = coverCrop(1080, 1920, 16 / 9);
    expect(r.w).toBeCloseTo(1080);
    expect(r.h).toBeCloseTo(607.5);
  });
});

describe("mainFace", () => {
  it("is the tallest face, or null", () => {
    expect(mainFace([])).toBeNull();
    expect(mainFace([[0.2, 0.5, 0.1, null], [0.7, 0.5, 0.3, null]])).toEqual([0.7, 0.5, 0.3, null]);
  });
});

describe("text fitting", () => {
  const box = { maxW: 800, maxH: 400, maxLines: 4, maxFont: 120, minFont: 40, lineHeight: 1.1, measure };

  it("wraps greedily and never exceeds the width", () => {
    const lines = wrapWords(["one", "two", "three", "four", "five"], 100, 20, measure);
    for (const l of lines) expect(l.join(" ").length * 10).toBeLessThanOrEqual(100);
    expect(lines.flat()).toEqual(["one", "two", "three", "four", "five"]);
  });

  it("keeps a short hook on one line at the largest size", () => {
    const fit = fitHook(["WAIT", "FOR", "IT"], box);
    expect(fit.fontPx).toBe(120);
    expect(fit.lines).toHaveLength(1);
    expect(fit.truncated).toBe(false);
  });

  it("shrinks a long hook until it fits the box in the allowed lines", () => {
    const words = hookWords("the three mistakes that quietly kill every new channel before it starts", "clean");
    const fit = fitHook(words, box);
    expect(fit.fontPx).toBeLessThan(120);
    expect(fit.fontPx).toBeGreaterThanOrEqual(40);
    expect(fit.lines.length).toBeLessThanOrEqual(4);
    expect(fit.lines.length * fit.lineHeightPx).toBeLessThanOrEqual(400.5);
    for (const l of fit.lines) expect(measure(l.join(" "), fit.fontPx)).toBeLessThanOrEqual(800 + 1e-6);
    expect(fit.truncated).toBe(false);
    expect(fit.lines.flat()).toEqual(words);
  });

  it("truncates with an ellipsis when even the smallest size cannot hold it", () => {
    const words = hookWords(Array.from({ length: 60 }, () => "something").join(" "), "clean");
    const fit = fitHook(words, box);
    expect(fit.truncated).toBe(true);
    expect(fit.fontPx).toBe(40);
    expect(fit.lines.length).toBeLessThanOrEqual(4);
    expect(fit.lines[fit.lines.length - 1]!.at(-1)).toBe("…");
    for (const l of fit.lines) expect(measure(l.join(" "), fit.fontPx)).toBeLessThanOrEqual(800 + 1e-6);
  });

  it("cuts a single word wider than the line instead of overflowing", () => {
    const fit = fitHook(["SUPERCALIFRAGILISTICEXPIALIDOCIOUSSUPERCALIFRAGILISTIC"], { ...box, maxW: 300, minFont: 40, maxFont: 40 });
    for (const l of fit.lines) expect(measure(l.join(" "), fit.fontPx)).toBeLessThanOrEqual(300 + 1e-6);
    expect(fit.lines.length).toBeGreaterThan(1);
  });

  it("balances lines without adding one", () => {
    const words = ["aaa", "bbb", "ccc", "ddd", "eee"];
    const greedy = wrapWords(words, 140, 20, measure);
    const balanced = balancedWrap(words, 140, 20, measure);
    expect(balanced.length).toBe(greedy.length);
    const width = (ls: string[][]) => Math.max(...ls.map((l) => measure(l.join(" "), 20)));
    expect(width(balanced)).toBeLessThanOrEqual(width(greedy));
    expect(balanced.flat()).toEqual(words);
  });

  it("handles an empty hook", () => {
    expect(wrapWords([], 100, 20, measure)).toEqual([]);
  });
});

describe("hook text", () => {
  it("capitalises for the bold look only and tidies spaces", () => {
    expect(hookWords("  stop   doing this ", "bold")).toEqual(["STOP", "DOING", "THIS"]);
    expect(hookWords("  stop   doing this ", "clean")).toEqual(["stop", "doing", "this"]);
    expect(hookWords("   ", "bold")).toEqual([]);
  });

  it("starts from the first suggestion, then the title", () => {
    expect(defaultHook(["", "  Why I quit  ", "Other"], "Title")).toBe("Why I quit");
    expect(defaultHook([], "My title")).toBe("My title");
    expect(defaultHook(undefined, "My title")).toBe("My title");
  });

  it("trims long text on a word boundary", () => {
    const t = trimHook("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen", 40);
    expect(t.length).toBeLessThanOrEqual(40);
    expect(t.endsWith("…")).toBe(true);
    expect(t).not.toMatch(/\s…$/);
    expect(trimHook("short", 40)).toBe("short");
  });

  it("picks the word to box: a number first, else the longest", () => {
    expect(emphasisIndex(["I", "MADE", "10K", "FAST"])).toBe(2);
    expect(emphasisIndex(["THE", "SECRET", "TO", "GROWING"])).toBe(3);
    expect(emphasisIndex(["A", "BIG", "WIN"])).toBe(-1);
    expect(emphasisIndex([])).toBe(-1);
    expect(emphasisIndex(["GOOD,", "STUFF!"])).toBe(1); // later of two equal words, punctuation ignored
  });
});

describe("colour", () => {
  it("parses and normalises hex", () => {
    expect(parseHex("#f80")).toEqual([255, 136, 0]);
    expect(parseHex("#FF3B1F")).toEqual([255, 59, 31]);
    expect(parseHex("red")).toBeNull();
    expect(parseHex(null)).toBeNull();
    expect(normalizeHex("#ff3b1f")).toBe("#FF3B1F");
    expect(normalizeHex("nonsense", "#112233")).toBe("#112233");
  });

  it("picks the ink that reads better on a box", () => {
    expect(readableInk("#FF3B1F")).toBe("#0D0D0D");
    expect(readableInk("#111111")).toBe("#FFFFFF");
    expect(readableInk("#FFD60A")).toBe("#0D0D0D");
    expect(readableInk("#2448FF")).toBe("#FFFFFF");
    for (const c of ["#FF3B1F", "#FFD60A", "#2448FF", "#4FD69C"]) expect(contrastRatio(c, readableInk(c))).toBeGreaterThan(4.5);
  });
});

describe("layout", () => {
  it("has a size and ratio for every shape", () => {
    for (const a of COVER_ASPECTS) expect(a.width / a.height).toBeCloseTo(a.ratio, 3);
    expect(aspectInfo("4:5").height).toBe(1350);
  });

  it("keeps vertical text clear of the platform buttons at the top and bottom", () => {
    for (const pos of ["top", "middle", "bottom"] as const) {
      const L = hookLayout("bold", "9:16", pos, 1080, 1920);
      expect(L.box.y).toBeGreaterThanOrEqual(1920 * 0.14);
      expect(L.box.y + L.box.h).toBeLessThanOrEqual(1920 * 0.78);
    }
  });

  it("keeps every text box inside the picture, with a margin", () => {
    for (const a of COVER_ASPECTS) {
      for (const pos of ["top", "middle", "bottom"] as const) {
        for (const look of ["bold", "clean"] as const) {
          const L = hookLayout(look, a.value, pos, a.width, a.height);
          expect(L.box.x).toBeGreaterThan(0);
          expect(L.box.x + L.box.w).toBeLessThan(a.width);
          expect(L.box.y).toBeGreaterThanOrEqual(0);
          expect(L.box.y + L.box.h).toBeLessThanOrEqual(a.height);
          expect(L.minFont).toBeLessThan(L.maxFont);
          expect(L.scrim.y0).toBeGreaterThanOrEqual(0);
          expect(L.scrim.y1).toBeLessThanOrEqual(a.height);
        }
      }
    }
  });
});

describe("coverFileName", () => {
  it("makes a safe name from the title", () => {
    expect(coverFileName("3 Mistakes (that kill channels)!", "9:16")).toBe("hilitr-cover-3-mistakes-that-kill-channels-9x16.jpg");
    expect(coverFileName("Café déjà vu", "1:1")).toBe("hilitr-cover-cafe-deja-vu-1x1.jpg");
  });

  it("falls back for an empty or symbol-only title and caps the length", () => {
    expect(coverFileName("???", "16:9")).toBe("hilitr-cover-clip-16x9.jpg");
    expect(coverFileName("a".repeat(200), "4:5").length).toBeLessThan(70);
  });
});

describe("drawCover", () => {
  function fakeCtx() {
    const calls: { fn: string; args: unknown[] }[] = [];
    const rec = (fn: string) => (...args: unknown[]) => {
      calls.push({ fn, args });
    };
    const ctx = {
      font: "",
      fillStyle: "",
      shadowColor: "",
      shadowBlur: 0,
      shadowOffsetY: 0,
      textBaseline: "",
      textAlign: "",
      imageSmoothingQuality: "",
      save: rec("save"),
      restore: rec("restore"),
      fillRect: rec("fillRect"),
      drawImage: rec("drawImage"),
      fillText: rec("fillText"),
      fill: rec("fill"),
      beginPath: rec("beginPath"),
      moveTo: rec("moveTo"),
      arcTo: rec("arcTo"),
      closePath: rec("closePath"),
      createLinearGradient: () => ({ addColorStop: rec("addColorStop") }),
      measureText(t: string) {
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10);
        return { width: t.length * px * 0.5 };
      },
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  }
  const params = { outW: 1080, outH: 1920, crop: { x: 100, y: 0, w: 607, h: 1080 }, look: "bold" as const, aspect: "9:16" as const, pos: "bottom" as const, hook: "I made 10K in a week", accent: "#FF3B1F", fontFamily: "Arial" };

  it.each(["tl", "tr", "bl", "br"] as const)("scales the %s logo equally in preview and download", (corner) => {
    const image = { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement;
    for (const k of [1, 2]) {
      const { ctx, calls } = fakeCtx();
      drawCover(ctx, {} as CanvasImageSource, {
        ...params, outW: 450 * k, outH: 800 * k, hook: k === 1 ? "" : params.hook, logo: { image, corner, size: 0.2 },
      });
      expect(calls.at(-1)?.args).toEqual([image, (corner[1] === "r" ? 342 : 18) * k, (corner[0] === "b" ? 737 : 18) * k, 90 * k, 45 * k]);
    }
  });

  it("keeps the cover usable without a decoded logo", () => {
    const { ctx, calls } = fakeCtx();
    const image = { naturalWidth: 0, naturalHeight: 0 } as HTMLImageElement;
    drawCover(ctx, {} as CanvasImageSource, { ...params, logo: { image, corner: "tr", size: 0.16 } });
    expect(calls.filter((call) => call.fn === "drawImage")).toHaveLength(1);
  });

  it("draws the cropped frame first, at the output size", () => {
    const { ctx, calls } = fakeCtx();
    drawCover(ctx, {} as CanvasImageSource, params);
    const img = calls.find((c) => c.fn === "drawImage")!;
    expect(img.args.slice(1)).toEqual([100, 0, 607, 1080, 0, 0, 1080, 1920]);
  });

  it("writes every word of the hook, capitalised for the bold look, and boxes one", () => {
    const { ctx, calls } = fakeCtx();
    const fit = drawCover(ctx, {} as CanvasImageSource, params)!;
    const words = calls.filter((c) => c.fn === "fillText").map((c) => c.args[0]);
    expect(words).toEqual(["I", "MADE", "10K", "IN", "A", "WEEK"]);
    expect(fit.truncated).toBe(false);
    expect(calls.filter((c) => c.fn === "fill")).toHaveLength(1);
  });

  it("draws the clean look in sentence case with an accent bar and no box", () => {
    const { ctx, calls } = fakeCtx();
    drawCover(ctx, {} as CanvasImageSource, { ...params, look: "clean" });
    expect(calls.filter((c) => c.fn === "fillText").map((c) => c.args[0])).toEqual(["I", "made", "10K", "in", "a", "week"]);
    expect(calls.filter((c) => c.fn === "fill")).toHaveLength(0);
    expect(calls.filter((c) => c.fn === "fillRect").length).toBeGreaterThanOrEqual(3); // background, scrim, bar
  });

  it("draws only the picture when the hook is empty", () => {
    const { ctx, calls } = fakeCtx();
    expect(drawCover(ctx, {} as CanvasImageSource, { ...params, hook: "   " })).toBeNull();
    expect(calls.some((c) => c.fn === "fillText")).toBe(false);
    expect(calls.some((c) => c.fn === "drawImage")).toBe(true);
  });

  it("keeps the text inside the picture at every shape", () => {
    for (const a of COVER_ASPECTS) {
      const { ctx, calls } = fakeCtx();
      drawCover(ctx, {} as CanvasImageSource, { ...params, aspect: a.value, outW: a.width, outH: a.height, hook: "Why nobody tells you the real reason your videos stall at three hundred views" });
      for (const c of calls.filter((x) => x.fn === "fillText")) {
        expect(c.args[1] as number).toBeGreaterThanOrEqual(0);
        expect(c.args[1] as number).toBeLessThan(a.width);
        expect(c.args[2] as number).toBeGreaterThan(0);
        expect(c.args[2] as number).toBeLessThan(a.height);
      }
    }
  });
});
