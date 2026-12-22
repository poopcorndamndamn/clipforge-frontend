import { describe, expect, it } from "vitest";
import { acknowledgeSave, mergeServerDraft } from "./editor-draft";

const base = { title: "Hello", caption_style: "pop", reframe_mode: "crop", caption_opts: null as { chunk?: number } | null };

describe("mergeServerDraft", () => {
  it("takes over what a style changed on the server", () => {
    const next = { ...base, caption_style: "karaoke", reframe_mode: "stack", caption_opts: { chunk: 3 } };
    expect(mergeServerDraft(base, base, next, {})).toEqual(next);
  });
  it("keeps an edit that is still being saved", () => {
    const draft = { ...base, caption_style: "bold" };
    const out = mergeServerDraft(draft, base, { ...base, caption_style: "karaoke", reframe_mode: "pip" }, { caption_style: "bold" });
    expect(out).toEqual({ ...draft, reframe_mode: "pip" });
  });
  it("leaves the text being typed alone when the server only trimmed it", () => {
    const draft = { ...base, title: "Hello there " };
    const saved = { ...base, title: "Hello there" };
    const synced = acknowledgeSave(base, saved, { title: "Hello there " });
    expect(mergeServerDraft(draft, synced, saved, {})).toBe(draft);
  });
  it("returns the same draft when nothing changed, comparing options by value", () => {
    const draft = { ...base, caption_opts: { chunk: 2 } };
    expect(mergeServerDraft(draft, draft, { ...draft, caption_opts: { chunk: 2 } }, {})).toBe(draft);
  });
});

describe("a save that comes back with someone else's change", () => {
  const clip = { title: "Old", start_s: 10, end_s: 40 };
  it("brings in the polished trims when Auto-polish ran just before the title was saved", () => {
    const draft = { ...clip, title: "New" }; // the title was edited, then Auto-polish clicked before the save went out
    const patch = { title: "New" };
    const answer = { title: "New", start_s: 12, end_s: 35 }; // the PATCH answer already holds the polished trims
    const synced = acknowledgeSave(clip, answer, patch);
    const merged = mergeServerDraft(draft, synced, answer, {});
    expect(merged).toEqual(answer);
    // Auto-polish's own answer arrives after it and changes nothing more
    expect(mergeServerDraft(merged, answer, answer, {})).toBe(merged);
  });
  it("still keeps an edit made while that save was on its way", () => {
    const synced = acknowledgeSave(clip, { title: "New", start_s: 12, end_s: 35 }, { title: "New" });
    const draft = { title: "New", start_s: 11, end_s: 40 };
    expect(mergeServerDraft(draft, synced, { title: "New", start_s: 12, end_s: 35 }, { start_s: 11 })).toEqual({ title: "New", start_s: 11, end_s: 35 });
  });
});
