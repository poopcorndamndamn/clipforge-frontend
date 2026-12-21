/**
 * Pure layout maths for the caption looks that need more than a colour change: Boxed, Karaoke and Minimal.
 *
 * Nothing here touches a canvas or the DOM, so the on-device renderer (lib/local/render.ts) and the editor preview
 * (components/app/caption-preview.tsx) share one set of numbers and the unit tests can check them exactly.
 */
import { cardTextOn } from "./caption-look";
import type { CaptionLine } from "./captions";

/** Which drawing routine a line gets. "standard" is every older look (classic, pop, bold, viral, neon). */
export type LineVariant = "boxed" | "karaoke" | "minimal" | "standard";

/**
 * The style name wins when the caller knows it; otherwise the line's own fields say what it is: a box colour means Boxed and
 * the sweep mode means Karaoke. Minimal has no field of its own, so it is only recognised by name.
 */
export function lineVariant(line: CaptionLine, style?: string | null): LineVariant {
  if (style === "boxed" || style === "karaoke" || style === "minimal") return style;
  if (style) return "standard";
  if (typeof line.box === "string" && line.box) return "boxed";
  if (line.mode === "sweep") return "karaoke";
  return "standard";
}

/** Index of the word being spoken at `t`, or -1 between words. Emoji never count as spoken. */
export function activeIndex(line: CaptionLine, t: number): number {
  return line.words.findIndex((w) => !w.emoji && t >= w.s && t < w.e);
}

/** How far the colour has swept through each word at `t`: 0 not yet spoken, 1 fully spoken, in between while it is said. */
export function sweepFractions(line: CaptionLine, t: number): number[] {
  return line.words.map((w) => {
    if (t >= w.e) return 1;
    if (t < w.s) return 0;
    return (t - w.s) / (w.e - w.s); // t >= s and t < e, so e > s here
  });
}

/** Fill of the Boxed look's box: the server's colour, else the line's highlight. */
export function boxColorOf(line: CaptionLine): string {
  return typeof line.box === "string" && line.box ? line.box : line.hl;
}

/** Text colour on the box: the server's choice, else black or white by contrast. */
export function boxInkOf(line: CaptionLine): string {
  return line.box_ink || cardTextOn(boxColorOf(line));
}

/**
 * The Boxed look's box, in em: about 0.16 em of padding around the glyphs on every side (the server's ASS box uses the same),
 * reaching 0.94 em above the baseline and 0.36 em below it.
 */
export const BOX = { padX: 0.16, padTop: 0.94, height: 1.3 } as const;

export interface PlacedWord {
  /** Index in the line's word list (rows may skip nothing, but this keeps highlights on the right word after wrapping). */
  index: number;
  text: string;
  x: number;
  width: number;
}

export interface PlacedRow {
  words: PlacedWord[];
  width: number;
  /** Baseline of the row, from the top of the caption block. */
  baseline: number;
}

export interface LineLayout {
  rows: PlacedRow[];
  /** Height of the whole block. */
  block: number;
}

export interface LayoutOptions {
  /** Frame width: rows are centred on it. */
  W: number;
  /** Widest a row may be before the next word wraps. */
  maxW: number;
  /** Width of the gap between words. */
  space: number;
  lineHeight: number;
  /** Where the first baseline sits inside a row. */
  baseline: number;
}

/** Wrap words into centred rows. `measure` returns a word's width in the font about to be drawn. */
export function layoutWords(texts: string[], measure: (text: string) => number, o: LayoutOptions): LineLayout {
  const groups: { index: number; text: string; width: number }[][] = [];
  let rowW = 0;
  texts.forEach((text, index) => {
    const width = measure(text);
    let row = groups[groups.length - 1];
    if (!row || (row.length > 0 && rowW + o.space + width > o.maxW)) {
      row = [];
      groups.push(row);
      rowW = 0;
    }
    row.push({ index, text, width });
    rowW += (row.length > 1 ? o.space : 0) + width;
  });
  const rows = groups.map((g, r): PlacedRow => {
    const total = g.reduce((a, w) => a + w.width, 0) + o.space * (g.length - 1);
    let x = (o.W - total) / 2;
    const words = g.map((w) => {
      const at = x;
      x += w.width + o.space;
      return { index: w.index, text: w.text, x: at, width: w.width };
    });
    return { words, width: total, baseline: r * o.lineHeight + o.baseline };
  });
  return { rows, block: rows.length * o.lineHeight };
}

export interface BoxOptions {
  px: number;
  /** Top of the caption block on the frame. */
  top: number;
  /** Horizontal padding, in em. */
  padX: number;
  /** How far the box reaches above the baseline, in em. */
  padTop: number;
  /** Box height, in em. */
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The rectangle behind one word of a laid-out line, or null when the word is not in the layout. */
export function boxRect(layout: LineLayout, wordIndex: number, o: BoxOptions): Rect | null {
  for (const row of layout.rows) {
    const word = row.words.find((w) => w.index === wordIndex);
    if (!word) continue;
    return { x: word.x - o.padX * o.px, y: o.top + row.baseline - o.padTop * o.px, w: word.width + 2 * o.padX * o.px, h: o.height * o.px };
  }
  return null;
}

/** Where a caption block sits: vertical videos keep the bottom fifth clear for the platform's own overlay. */
export function captionTop(H: number, W: number, block: number, position: "top" | "middle" | "bottom"): number {
  const bottom = H / W >= 1.7 ? 0.8 : 0.91;
  return position === "top" ? H * 0.12 : position === "middle" ? (H - block) / 2 : H * bottom - block;
}

export interface VariantMetrics {
  /** Font size in frame pixels. */
  px: number;
  /** CSS font weight: 900 for the heavy face, 400 for regular. */
  weight: number;
  /** Outline thickness as a share of the font size; 0 draws none. */
  strokeEm: number;
  /** Line height as a share of the font size. */
  lineEm: number;
}

/**
 * Type size and weight per look. `size` is the clip's subtitle size (px on a 1080-wide frame), `scale` the line's own scale;
 * `outline` (a multiplier) and `weight` come from the server's line and default to a normal heavy line.
 */
export function variantMetrics(
  variant: LineVariant,
  size: number,
  W: number,
  scale: number,
  extra: { outline?: number; weight?: "heavy" | "regular" } = {},
): VariantMetrics {
  const px = Math.max(12, Math.round((size * W * scale) / 1080));
  const outline = extra.outline !== undefined && extra.outline >= 0 ? extra.outline : 1;
  const baseStroke = variant === "karaoke" ? 0.16 : 0.14;
  const lineEm = variant === "boxed" ? 1.45 : variant === "minimal" ? 1.25 : 1.2;
  return { px, weight: extra.weight === "regular" ? 400 : 900, strokeEm: baseStroke * outline, lineEm };
}
