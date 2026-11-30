import { describe, expect, it } from "vitest";
import { groupWords, looksLikeWords } from "./phrases";

const w = (start: number, end: number, text: string) => ({ start, end, text });

describe("groupWords", () => {
  const words = [w(0.5, 0.9, "Why"), w(0.9, 1.3, "does"), w(1.3, 1.9, "money"), w(1.9, 2.4, "matter?"), w(2.6, 3.0, "Because"), w(3.0, 3.4, "it"), w(3.4, 4.1, "compounds.")];

  it("ends a phrase at a sentence end and keeps every word's own time", () => {
    const phrases = groupWords(words);
    expect(phrases.map((p) => p.text)).toEqual(["Why does money matter?", "Because it compounds."]);
    expect(phrases[0]).toMatchObject({ start: 0.5, end: 2.4 });
    expect(phrases[0]!.words[2]).toEqual([1.3, 1.9, "money"]);
  });

  it("ends a phrase at a long pause even without punctuation", () => {
    const phrases = groupWords([w(0, 0.4, "so"), w(0.4, 0.8, "yeah"), w(2.0, 2.4, "next"), w(2.4, 2.9, "thing")]);
    expect(phrases.map((p) => p.text)).toEqual(["so yeah", "next thing"]);
  });

  it("splits a run-on without punctuation into phrases of bounded length", () => {
    const run = Array.from({ length: 60 }, (_, i) => w(i * 0.3, i * 0.3 + 0.28, `w${i}`));
    const phrases = groupWords(run);
    expect(phrases.length).toBeGreaterThan(2);
    expect(phrases.every((p) => p.end - p.start <= 9 && p.words.length <= 22)).toBe(true);
    expect(phrases.flatMap((p) => p.words)).toHaveLength(60);
  });

  it("gives a zero-length word a tiny duration and skips empty chunks", () => {
    const phrases = groupWords([w(1, 1, "hi"), w(1.1, 1.5, "  "), w(1.5, 2, "there.")]);
    expect(phrases).toHaveLength(1);
    expect(phrases[0]!.words[0]![1]).toBeGreaterThan(1);
    expect(phrases[0]!.text).toBe("hi there.");
  });

  it("joins Japanese and Chinese without spaces", () => {
    expect(groupWords([w(0, 0.3, "今日"), w(0.3, 0.6, "は"), w(0.6, 1, "晴れ。")])[0]!.text).toBe("今日は晴れ。");
  });
});

describe("looksLikeWords", () => {
  it("tells word chunks from phrase chunks", () => {
    expect(looksLikeWords([w(0, 1, "a"), w(1, 2, "b"), w(2, 3, "c")])).toBe(true);
    expect(looksLikeWords([w(0, 4, "this is a whole phrase"), w(4, 8, "and another long phrase here"), w(8, 9, "ok then")])).toBe(false);
  });
});
