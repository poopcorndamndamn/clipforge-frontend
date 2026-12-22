import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { CAPTION_STYLE_SPECS } from "./captions";
import {
  MAX_NAME,
  MAX_PRESETS,
  buildSaveRequest,
  bulkReaches,
  bulkResultMessage,
  cleanName,
  clipHasLook,
  describeSettings,
  formatSaved,
  inkFor,
  nameProblem,
  nameProblemMessage,
  normalizeApplied,
  normalizeBulk,
  normalizePresetList,
  normalizeSettings,
  presetErrorMessage,
  swatchFor,
} from "./presets";

describe("normalizeSettings", () => {
  it("keeps valid keys and drops unknown or malformed ones", () => {
    const s = normalizeSettings({ caption_style: "boxed", highlight: "yellow", chunk: 3, emoji: true, layout: "stack", subtitle_position: "middle", bogus: 1, title_overlay: "yes", subtitle_size: "big" });
    expect(s).toEqual({ caption_style: "boxed", highlight: "yellow", chunk: 3, emoji: true, layout: "stack", subtitle_position: "middle" });
  });
  it("clamps chunk and size into the ranges the server accepts", () => {
    expect(normalizeSettings({ chunk: 99, subtitle_size: 5 })).toEqual({ chunk: 6, subtitle_size: 24 });
    expect(normalizeSettings({ chunk: 0, subtitle_size: 500 })).toEqual({ chunk: 1, subtitle_size: 120 });
  });
  it("rejects a layout or position this build does not know", () => {
    expect(normalizeSettings({ layout: "split", subtitle_position: "left" })).toEqual({});
  });
  it("keeps false values (they are choices, not blanks)", () => {
    expect(normalizeSettings({ subtitles_enabled: false, title_overlay: false, emoji: false })).toEqual({ subtitles_enabled: false, title_overlay: false, emoji: false });
  });
  it("returns an empty object for junk", () => {
    expect(normalizeSettings(null)).toEqual({});
    expect(normalizeSettings([1])).toEqual({});
  });
});

describe("bulkReaches", () => {
  it("follows the server: drafts always, other clips only when asked, rejected ones never", () => {
    expect(bulkReaches("draft", true)).toBe(true);
    expect(bulkReaches("exported", true)).toBe(false);
    expect(bulkReaches("suggested", true)).toBe(false);
    expect(bulkReaches("exported", false)).toBe(true);
    expect(bulkReaches("rejected", false)).toBe(false);
  });
});

describe("normalizePresetList", () => {
  it("reads both lists and drops entries without an id or name", () => {
    const out = normalizePresetList({
      builtin: [{ id: "builtin:hype", name: "Hype", blurb: "Loud", settings: { caption_style: "viral" } }, { name: "no id" }, null],
      mine: [{ id: "7", name: "Mine", settings: { layout: "pip" }, created_at: "2026-12-20T10:00:00Z" }, { id: "8" }],
    });
    expect(out.builtin).toEqual([{ id: "builtin:hype", name: "Hype", blurb: "Loud", settings: { caption_style: "viral" } }]);
    expect(out.mine).toEqual([{ id: "7", name: "Mine", settings: { layout: "pip" }, created_at: "2026-12-20T10:00:00Z" }]);
  });
  it("copes with a missing or odd answer", () => {
    expect(normalizePresetList(undefined)).toEqual({ builtin: [], mine: [] });
    expect(normalizePresetList({ builtin: "x", mine: 3 })).toEqual({ builtin: [], mine: [] });
  });
});

describe("normalizeApplied and normalizeBulk", () => {
  it("reads the applied sentences and the clip", () => {
    const r = normalizeApplied({ applied: ["Captions: Boxed", "", 4], clip: { id: "c1", title: "T" } });
    expect(r.applied).toEqual(["Captions: Boxed"]);
    expect(r.clip?.id).toBe("c1");
  });
  it("gives no clip when the answer has none", () => {
    expect(normalizeApplied({ applied: [] })).toEqual({ applied: [], clip: null });
    expect(normalizeApplied("nope")).toEqual({ applied: [], clip: null });
  });
  it("reads whole counts and treats junk as 0", () => {
    expect(normalizeBulk({ updated: 3, skipped: 2 })).toEqual({ updated: 3, skipped: 2 });
    expect(normalizeBulk({ updated: -1, skipped: "x" })).toEqual({ updated: 0, skipped: 0 });
    expect(normalizeBulk(null)).toEqual({ updated: 0, skipped: 0 });
  });
});

describe("bulkResultMessage", () => {
  it("uses the contract wording with both figures", () => {
    expect(bulkResultMessage({ updated: 5, skipped: 2 })).toBe("5 clips updated, 2 left as they were");
    expect(bulkResultMessage({ updated: 1, skipped: 0 })).toBe("1 clip updated, 0 left as they were");
    expect(bulkResultMessage({ updated: 0, skipped: 4 })).toBe("0 clips updated, 4 left as they were");
  });
});

describe("names", () => {
  it("trims, collapses spaces and cuts to the limit", () => {
    expect(cleanName("  My   look ")).toBe("My look");
    expect(cleanName("x".repeat(80))).toHaveLength(MAX_NAME);
  });
  it("flags empty, taken and over-the-cap names", () => {
    expect(nameProblem("   ", [])).toBe("empty");
    expect(nameProblem(" Night  ", [{ name: "Night" }])).toBe("taken");
    expect(nameProblem("Fresh", [{ name: "Night" }])).toBeNull();
    const full = Array.from({ length: MAX_PRESETS }, (_, i) => ({ name: `s${i}` }));
    expect(nameProblem("Fresh", full)).toBe("limit");
  });
  it("words the problems plainly", () => {
    expect(nameProblemMessage("taken")).toMatch(/already have/);
    expect(nameProblemMessage("limit")).toContain("30");
    expect(nameProblemMessage("empty")).toBeNull();
    expect(nameProblemMessage(null)).toBeNull();
  });
  it("builds the save request from a clip", () => {
    expect(buildSaveRequest("  Late  night ", "clip-9")).toEqual({ name: "Late night", from_clip: "clip-9" });
  });
});

describe("presetErrorMessage", () => {
  it("explains the two named conflicts", () => {
    expect(presetErrorMessage(new ApiError(409, "preset_name_taken", "dup"))).toMatch(/already have a style/);
    expect(presetErrorMessage(new ApiError(409, "preset_limit", "cap"))).toContain("30");
  });
  it("explains a missing style and keeps other messages", () => {
    expect(presetErrorMessage(new ApiError(404, "not_found", "x"))).toMatch(/gone/);
    expect(presetErrorMessage(new ApiError(500, "boom", "The server broke"))).toBe("The server broke");
    expect(presetErrorMessage(new Error("plain"))).toBe("plain");
  });
});

describe("describeSettings", () => {
  it("lists only what the style sets, in a fixed order", () => {
    expect(describeSettings({ layout: "stack", caption_style: "boxed", highlight: "yellow", chunk: 1, title_overlay: false })).toEqual([
      "Boxed captions",
      "Yellow highlight",
      "1 word a line",
      "Title card off",
      "Stacked layout",
    ]);
  });
  it("says captions are off", () => {
    expect(describeSettings({ subtitles_enabled: false, title_overlay: true })).toEqual(["Captions off", "Title card on"]);
  });
  it("names positions and sizes", () => {
    expect(describeSettings({ subtitle_position: "top", subtitle_size: 80, emoji: true, animation: "pop" })).toEqual(["Pop in", "Emoji on", "Captions at the top", "Caption size 80"]);
  });
  it("falls back to the id for a look this build does not know", () => {
    expect(describeSettings({ caption_style: "future" })).toEqual(["future captions"]);
  });
  it("is empty for an empty style", () => {
    expect(describeSettings({})).toEqual([]);
  });
});

describe("chunk null (the look's own line length)", () => {
  it("is kept by normalizeSettings and described in plain words", () => {
    expect(normalizeSettings({ chunk: null })).toEqual({ chunk: null });
    expect(describeSettings({ chunk: null })).toEqual(["Default line length"]);
    expect(describeSettings({ chunk: 1 })).toEqual(["1 word a line"]);
  });
});

describe("clipHasLook", () => {
  const clip = { caption_style: "boxed", caption_opts: { highlight: "yellow", chunk: 3 }, subtitles_enabled: true, subtitle_position: "bottom", subtitle_size: 60, title_overlay: true, reframe_mode: "crop" };
  it("is true only when every set value matches", () => {
    expect(clipHasLook(clip, { caption_style: "boxed", highlight: "yellow", chunk: 3, layout: "crop" })).toBe(true);
    expect(clipHasLook(clip, { caption_style: "boxed", layout: "stack" })).toBe(false);
    expect(clipHasLook(clip, { subtitle_size: 61 })).toBe(false);
  });
  it("does not claim a match for a caption option the clip never stated", () => {
    expect(clipHasLook({ ...clip, caption_opts: null }, { highlight: "yellow" })).toBe(false);
    expect(clipHasLook(clip, { emoji: true })).toBe(false);
    expect(clipHasLook({ ...clip, title_overlay: undefined }, { title_overlay: false })).toBe(false);
  });
  it("treats an absent chunk or emoji key as the look's defaults, as the server stores them", () => {
    expect(clipHasLook({ ...clip, caption_opts: { highlight: "yellow" } }, { chunk: null, emoji: false, highlight: "yellow" })).toBe(true);
    expect(clipHasLook(clip, { chunk: null })).toBe(false); // this clip has chunk 3 set
    expect(clipHasLook({ ...clip, caption_opts: { emoji: true } }, { emoji: false })).toBe(false);
  });
  it("is false for an empty style", () => {
    expect(clipHasLook(clip, {})).toBe(false);
  });
});

describe("inkFor", () => {
  it("picks black on light colours and white on dark ones", () => {
    expect(inkFor("#FFD60A")).toBe("#0A0A0A");
    expect(inkFor("#39E639")).toBe("#0A0A0A");
    expect(inkFor("#FFFFFF")).toBe("#0A0A0A");
    expect(inkFor("#1D4ED8")).toBe("#FFFFFF");
    expect(inkFor("#5B21B6")).toBe("#FFFFFF");
    expect(inkFor("#000000")).toBe("#FFFFFF");
  });
  it("falls back to white for something that is not a hex", () => {
    expect(inkFor("nope")).toBe("#FFFFFF");
  });
});

describe("swatchFor", () => {
  it("draws nothing when captions are off", () => {
    expect(swatchFor({ subtitles_enabled: false, caption_style: "viral" })).toEqual({ kind: "off" });
  });
  it("uses the real look: Boxed lights one word inside a coloured box with readable ink", () => {
    const s = swatchFor({ caption_style: "boxed" });
    if (s.kind !== "text") throw new Error("expected text");
    expect(s.box).toBe(true);
    expect(s.color).toBe("#FFD60A");
    expect(s.ink).toBe("#0A0A0A");
    expect(s.words.map((w) => w.lit)).toEqual([false, true, false, false]);
    expect(s.words[0].text).toBe("THIS");
  });
  it("sweeps the first two words for Karaoke and none for Minimal", () => {
    const k = swatchFor({ caption_style: "karaoke" });
    const m = swatchFor({ caption_style: "minimal" });
    if (k.kind !== "text" || m.kind !== "text") throw new Error("expected text");
    expect(k.words.map((w) => w.lit)).toEqual([true, true, false, false]);
    expect(k.words[0].text).toBe("this");
    expect(m.words.every((w) => !w.lit)).toBe(true);
    expect(m.heavy).toBe(false);
    expect(m.size).toBeLessThan(13);
  });
  it("lets the style's own highlight win over the look's", () => {
    const s = swatchFor({ caption_style: "pop", highlight: "pink" });
    if (s.kind !== "text") throw new Error("expected text");
    expect(s.color).toBe("#FF4FD8");
  });
  it("lights two key words for the key-word looks and glows for Neon", () => {
    const s = swatchFor({ caption_style: "neon" });
    if (s.kind !== "text") throw new Error("expected text");
    expect(s.glow).toBe(true);
    expect(s.words.map((w) => w.lit)).toEqual([false, true, false, true]);
  });
  it("draws a style with no caption look as plain text", () => {
    const s = swatchFor({ layout: "pip" });
    if (s.kind !== "text") throw new Error("expected text");
    expect(s.words.every((w) => !w.lit)).toBe(true);
    expect(s.box).toBe(false);
  });
  it("can draw every look the app knows", () => {
    for (const spec of CAPTION_STYLE_SPECS) expect(swatchFor({ caption_style: spec.id }).kind).toBe("text");
  });
});

describe("formatSaved", () => {
  it("formats a date and survives junk", () => {
    expect(formatSaved("2026-12-20T10:00:00Z")).toMatch(/20 Dec/);
    expect(formatSaved("not a date")).toBe("");
    expect(formatSaved(null)).toBe("");
  });
});
