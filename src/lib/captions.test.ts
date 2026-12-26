import { describe, expect, it } from "vitest";
import { CAPTION_STYLES, CAPTION_STYLE_SPECS, type CaptionLine, describeStyle, lineAt, mergeCaptionCatalog, styleChoices } from "./captions";

describe("caption style table", () => {
  it("has the eight looks, the three new ones last", () => {
    expect(CAPTION_STYLES.map((c) => c.value)).toEqual(["viral", "neon", "pop", "bold", "classic", "boxed", "karaoke", "minimal"]);
  });
  it("keeps the picker list and the layout table in step", () => {
    expect(CAPTION_STYLE_SPECS.map((s) => s.id)).toEqual(CAPTION_STYLES.map((c) => c.value));
    for (const c of CAPTION_STYLES) expect(c.hint.length).toBeGreaterThan(10);
  });
  it("describes the new looks the way the contract does", () => {
    const by = Object.fromEntries(CAPTION_STYLE_SPECS.map((s) => [s.id, s]));
    expect(by.boxed).toMatchObject({ box: true, mode: "active" });
    expect(by.karaoke).toMatchObject({ mode: "sweep", box: false });
    expect(by.minimal).toMatchObject({ upper: false, mode: "none", glow: false, box: false });
    expect(by.minimal!.scale).toBeLessThan(by.classic!.scale);
  });
  it("keeps every chunk inside the 1 to 6 words the server allows", () => {
    for (const s of CAPTION_STYLE_SPECS) expect(s.chunk).toBeLessThanOrEqual(6);
  });
});

describe("mergeCaptionCatalog", () => {
  it("returns the local table when there is no answer", () => {
    expect(mergeCaptionCatalog(undefined)).toEqual(CAPTION_STYLE_SPECS);
    expect(mergeCaptionCatalog(null)).toEqual(CAPTION_STYLE_SPECS);
    expect(mergeCaptionCatalog({ styles: "nope" })).toEqual(CAPTION_STYLE_SPECS);
    expect(mergeCaptionCatalog({})).toEqual(CAPTION_STYLE_SPECS);
  });
  it("lets the server's numbers win and keeps the local hint and label", () => {
    const out = mergeCaptionCatalog({ styles: [{ id: "boxed", label: "Boxed", upper: true, chunk: 2, mode: "active", highlight: "cyan", scale: 1.3, glow: false, box: true, box_color: "#22D3EE" }] });
    const boxed = out.find((s) => s.id === "boxed")!;
    expect(boxed.chunk).toBe(2);
    expect(boxed.box_color).toBe("#22D3EE");
    expect(boxed.hint).toBe(CAPTION_STYLE_SPECS.find((s) => s.id === "boxed")!.hint);
    expect(out.map((s) => s.id)).toEqual(CAPTION_STYLE_SPECS.map((s) => s.id));
  });
  it("adds a look the server knows and this build does not, with a hint written from its fields", () => {
    const out = mergeCaptionCatalog({ styles: [{ id: "stamp", label: "Stamp", upper: true, chunk: 2, mode: "active", highlight: "red", scale: 1, glow: false, box: true, box_color: "#FF3B30" }] });
    const stamp = out.find((s) => s.id === "stamp")!;
    expect(stamp.hint).toMatch(/box/i);
    expect(out.at(-1)!.id).toBe("stamp");
  });
  it("ignores malformed entries instead of throwing", () => {
    const out = mergeCaptionCatalog({ styles: [null, 4, { id: 7 }, { label: "x" }, { id: "boxed", chunk: "many" }] });
    expect(out).toEqual(CAPTION_STYLE_SPECS);
  });
  it("tolerates an unknown mode by falling back to the local one", () => {
    const out = mergeCaptionCatalog({ styles: [{ id: "karaoke", mode: "rainbow" }] });
    expect(out.find((s) => s.id === "karaoke")!.mode).toBe("sweep");
  });
  it("does not mutate the local table", () => {
    const before = JSON.stringify(CAPTION_STYLE_SPECS);
    mergeCaptionCatalog({ styles: [{ id: "boxed", chunk: 1 }] });
    expect(JSON.stringify(CAPTION_STYLE_SPECS)).toBe(before);
  });
});

describe("describeStyle", () => {
  it("writes plain words for a box, a sweep, and a small look", () => {
    expect(describeStyle({ upper: true, chunk: 3, mode: "active", glow: false, box: true, scale: 1 })).toMatch(/box/i);
    expect(describeStyle({ upper: false, chunk: 5, mode: "sweep", glow: false, box: false, scale: 1 })).toMatch(/sweep|fills/i);
    expect(describeStyle({ upper: false, chunk: 0, mode: "none", glow: false, box: false, scale: 0.7 })).toMatch(/small/i);
  });
});

describe("styleChoices", () => {
  it("gives the picker value, label and hint", () => {
    const c = styleChoices(CAPTION_STYLE_SPECS);
    expect(c[0]).toEqual({ value: "viral", label: "Viral", hint: CAPTION_STYLE_SPECS[0]!.hint });
  });
});

describe("lineAt", () => {
  const lines = [{ start: 0, end: 1 }, { start: 1, end: 2 }] as CaptionLine[];
  it("finds the line on screen", () => {
    expect(lineAt(lines, 1.5)).toBe(lines[1]);
    expect(lineAt(lines, 2)).toBeUndefined();
  });
});
