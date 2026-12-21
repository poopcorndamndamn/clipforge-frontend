import { describe, expect, it } from "vitest";
import {
  ALL_VARY,
  MAX_VARIANTS,
  buildRequest,
  clampCount,
  limitMessage,
  mergeVariants,
  normalizeVariants,
  remainingSlots,
  toggleVary,
  uniquenessBand,
} from "./variants";

const clip = (id: string, title = "Clip v2") => ({ id, title, caption_style: "pop" });

describe("remainingSlots and clampCount", () => {
  it("allows twelve in total per source clip", () => {
    expect(MAX_VARIANTS).toBe(12);
    expect(remainingSlots(0)).toBe(12);
    expect(remainingSlots(5)).toBe(7);
    expect(remainingSlots(12)).toBe(0);
    expect(remainingSlots(20)).toBe(0);
  });
  it("keeps the stepper between 1 and what is left", () => {
    expect(clampCount(0, 12)).toBe(1);
    expect(clampCount(99, 12)).toBe(12);
    expect(clampCount(8, 3)).toBe(3);
    expect(clampCount(2.7, 12)).toBe(3);
  });
  it("returns 0 when nothing is left, so the panel can say so", () => {
    expect(clampCount(4, 0)).toBe(0);
  });
  it("treats junk as one", () => {
    expect(clampCount(Number.NaN, 12)).toBe(1);
  });
});

describe("toggleVary", () => {
  it("adds and removes, keeping the canonical order", () => {
    expect(toggleVary(["caption", "crop"], "zoom")).toEqual(["caption", "zoom", "crop"]);
    expect(toggleVary(["caption", "zoom"], "caption")).toEqual(["zoom"]);
  });
  it("never lets the last choice go, so a request always changes something", () => {
    expect(toggleVary(["hook"], "hook")).toEqual(["hook"]);
  });
});

describe("buildRequest", () => {
  it("sends the count and the chosen kinds", () => {
    expect(buildRequest(4, ["caption", "color"])).toEqual({ count: 4, vary: ["caption", "color"] });
  });
  it("clamps the count into the contract's 1..12", () => {
    expect(buildRequest(40, ALL_VARY).count).toBe(12);
    expect(buildRequest(0, ALL_VARY).count).toBe(1);
  });
  it("falls back to everything when nothing is chosen", () => {
    expect(buildRequest(3, []).vary).toEqual([...ALL_VARY]);
  });
});

describe("normalizeVariants", () => {
  const item = (id: string, u: number) => ({ clip: clip(id), changes: ["Caption style: Boxed"], uniqueness: u });
  it("reads the create response", () => {
    const out = normalizeVariants({ variants: [item("a", 80), item("b", 60)], batch_uniqueness: 70 });
    expect(out.variants.map((v) => v.clip.id)).toEqual(["a", "b"]);
    expect(out.batchUniqueness).toBe(70);
  });
  it("reads a bare list and works out the batch figure itself", () => {
    const out = normalizeVariants([item("a", 80), item("b", 60)]);
    expect(out.batchUniqueness).toBe(70);
  });
  it("reads a list of plain clips, with no changes and no score", () => {
    const out = normalizeVariants([clip("a"), clip("b")]);
    expect(out.variants).toHaveLength(2);
    expect(out.variants[0]).toMatchObject({ changes: [], uniqueness: null });
    expect(out.batchUniqueness).toBeNull();
  });
  it("returns an empty batch for nothing, null or rubbish", () => {
    for (const raw of [undefined, null, 5, "x", {}, { variants: "no" }]) {
      expect(normalizeVariants(raw)).toEqual({ variants: [], batchUniqueness: null });
    }
  });
  it("drops entries with no clip id", () => {
    const out = normalizeVariants({ variants: [item("a", 50), { clip: {}, changes: [] }, null, { changes: ["x"] }] });
    expect(out.variants.map((v) => v.clip.id)).toEqual(["a"]);
  });
  it("keeps only text in changes and bounds uniqueness to 0..100", () => {
    const out = normalizeVariants({ variants: [{ clip: clip("a"), changes: ["ok", 3, null], uniqueness: 140 }] });
    expect(out.variants[0]).toMatchObject({ changes: ["ok"], uniqueness: 100 });
  });
});

describe("mergeVariants", () => {
  const v = (id: string) => ({ clip: clip(id), changes: [], uniqueness: 50 });
  it("puts new variants after the ones already there and never repeats a clip", () => {
    const out = mergeVariants([v("a"), v("b")], [v("b"), v("c")]);
    expect(out.map((x) => x.clip.id)).toEqual(["a", "b", "c"]);
  });
  it("lets the newer copy of a clip replace the old one", () => {
    const newer = { clip: clip("a", "Fresh"), changes: ["new"], uniqueness: 90 };
    expect(mergeVariants([v("a")], [newer])[0]).toBe(newer);
  });
});

describe("uniquenessBand", () => {
  it("names the bands and never relies on colour alone", () => {
    expect(uniquenessBand(90)).toMatchObject({ tone: "good", label: "Very different" });
    expect(uniquenessBand(55)).toMatchObject({ tone: "ok", label: "Different" });
    expect(uniquenessBand(20)).toMatchObject({ tone: "low", label: "Close to the original" });
  });
  it("has hard edges at 70 and 40", () => {
    expect(uniquenessBand(70).tone).toBe("good");
    expect(uniquenessBand(69.9).tone).toBe("ok");
    expect(uniquenessBand(40).tone).toBe("ok");
    expect(uniquenessBand(39.9).tone).toBe("low");
  });
  it("copes with a missing score", () => {
    expect(uniquenessBand(null)).toMatchObject({ tone: "none", label: "Not scored" });
  });
});

describe("limitMessage", () => {
  it("says how many are left", () => {
    expect(limitMessage(0)).toMatch(/12 variations/);
    expect(limitMessage(9)).toMatch(/3 more/);
    expect(limitMessage(11)).toMatch(/1 more/);
    expect(limitMessage(12)).toMatch(/limit/i);
  });
});
