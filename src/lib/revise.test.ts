import { describe, expect, it } from "vitest";
import { NOTE_MAX, REVISE_EXAMPLES, appendExample, checkNote, normalizeNote, plural, summarize } from "./revise";

describe("normalizeNote / checkNote", () => {
  it("squeezes whitespace and trims", () => {
    expect(normalizeNote("  start 2   seconds\nlater \t")).toBe("start 2 seconds later");
  });

  it("rejects empty and whitespace-only notes", () => {
    expect(checkNote("")).toMatchObject({ ok: false, reason: "empty" });
    expect(checkNote(" \n\t ")).toMatchObject({ ok: false, reason: "empty" });
  });

  it("accepts a note of exactly the limit and rejects one past it", () => {
    expect(checkNote("a".repeat(NOTE_MAX))).toEqual({ ok: true, note: "a".repeat(NOTE_MAX) });
    const over = checkNote("a".repeat(NOTE_MAX + 1));
    expect(over).toMatchObject({ ok: false, reason: "too_long" });
    expect(over.ok ? "" : over.message).toContain("301");
  });

  it("measures the limit after tidying whitespace, like the server sees it", () => {
    expect(checkNote(`${"a ".repeat(100)}   `).ok).toBe(true);
  });
});

describe("REVISE_EXAMPLES", () => {
  it("has a handful of unique, non-empty notes that fit the limit", () => {
    expect(REVISE_EXAMPLES.length).toBeGreaterThanOrEqual(6);
    expect(REVISE_EXAMPLES.length).toBeLessThanOrEqual(12);
    const notes = REVISE_EXAMPLES.map((e) => e.note);
    expect(new Set(notes.map((n) => n.toLowerCase())).size).toBe(notes.length);
    for (const n of notes) {
      expect(n).toBe(n.trim());
      expect(checkNote(n).ok).toBe(true);
    }
  });

  it("covers trimming, length, captions, framing, pauses and the title", () => {
    const groups = new Set(REVISE_EXAMPLES.map((e) => e.group));
    for (const g of ["trim", "length", "captions", "framing", "audio", "overlay"] as const) expect(groups.has(g)).toBe(true);
  });

  it("only uses wording the server rules are documented to understand", () => {
    // Each example must contain at least one supported phrase from the Unit G1 list, so a chip never produces an ignored note.
    const supported = /start .* later|cut the first|make it \d+ seconds|captions? .*(green|bigger)|karaoke|zoom in|square|cut the pauses|title (on|off)/i;
    for (const e of REVISE_EXAMPLES) expect(e.note).toMatch(supported);
  });
});

describe("appendExample", () => {
  it("uses the example alone when the field is empty", () => {
    expect(appendExample("", "Start 2 seconds later")).toBe("Start 2 seconds later");
    expect(appendExample("   ", "Zoom in")).toBe("Zoom in");
  });

  it("joins with a comma and lower-cases the first letter", () => {
    expect(appendExample("Start 2 seconds later", "Captions bigger")).toBe("Start 2 seconds later, captions bigger");
  });

  it("does not stack separators when the note already ends with one", () => {
    expect(appendExample("zoom in, ", "Make it square")).toBe("zoom in, make it square");
    expect(appendExample("zoom in;", "Make it square")).toBe("zoom in, make it square");
  });

  it("leaves the text alone when the result would pass the limit", () => {
    const long = "x".repeat(NOTE_MAX - 5);
    expect(appendExample(long, "Captions bigger")).toBe(long);
  });
});

describe("plural / summarize", () => {
  it("pluralises", () => {
    expect(plural(1, "change", "changes")).toBe("1 change");
    expect(plural(0, "change", "changes")).toBe("0 changes");
    expect(plural(3, "change", "changes")).toBe("3 changes");
  });

  it("everything understood", () => {
    expect(summarize(2, 0)).toEqual({ outcome: "done", headline: "2 changes made." });
    expect(summarize(1, 0).headline).toBe("1 change made.");
  });

  it("some understood, some not", () => {
    const s = summarize(2, 1);
    expect(s.outcome).toBe("partial");
    expect(s.headline).toBe("2 changes made. 1 part of your note was not understood.");
    expect(summarize(1, 3).headline).toContain("3 parts of your note were not understood");
  });

  it("nothing understood, or nothing at all", () => {
    expect(summarize(0, 2).outcome).toBe("nothing");
    expect(summarize(0, 2).headline).toMatch(/^Nothing changed/);
    expect(summarize(0, 0)).toEqual({ outcome: "nothing", headline: "Nothing changed." });
  });
});
