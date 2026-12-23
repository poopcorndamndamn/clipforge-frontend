/**
 * Cover maker maths: which frame to offer, how to crop it to the chosen shape, how to fit the hook line, and how to draw it.
 *
 * Everything here is plain arithmetic on numbers (or calls on a canvas context handed in), so it runs under unit tests with no
 * browser. The component in components/app/cover-maker.tsx does the video seeking and the face finding; nothing in this file
 * or that component sends a picture anywhere. The cover is made and downloaded on the user's own device.
 */
import type { FaceRow } from "./local/objects";
import { cropFractions } from "./reframe";

/* ------------------------------------------------------------------------------------------------ shapes and looks */

export type CoverAspect = "9:16" | "4:5" | "1:1" | "16:9";
export type CoverLook = "bold" | "clean";
export type TextPos = "top" | "middle" | "bottom";

export interface CoverAspectInfo {
  value: CoverAspect;
  label: string;
  sub: string;
  ratio: number;
  /** Size of the downloaded JPG: 1080 px on the short side, which every platform accepts and none shrinks much. */
  width: number;
  height: number;
}

export const COVER_ASPECTS: readonly CoverAspectInfo[] = [
  { value: "9:16", label: "9:16", sub: "Reels, Shorts, TikTok", ratio: 9 / 16, width: 1080, height: 1920 },
  { value: "4:5", label: "4:5", sub: "Feed portrait", ratio: 4 / 5, width: 1080, height: 1350 },
  { value: "1:1", label: "1:1", sub: "Square", ratio: 1, width: 1080, height: 1080 },
  { value: "16:9", label: "16:9", sub: "YouTube, landscape", ratio: 16 / 9, width: 1920, height: 1080 },
];

export function aspectInfo(a: CoverAspect): CoverAspectInfo {
  return COVER_ASPECTS.find((x) => x.value === a) ?? COVER_ASPECTS[0]!;
}

export const COVER_LOOKS: readonly { value: CoverLook; label: string; sub: string }[] = [
  { value: "bold", label: "Bold", sub: "Heavy capitals, one word boxed" },
  { value: "clean", label: "Clean", sub: "Sentence case, a thin accent bar" },
];

export const TEXT_POSITIONS: readonly { value: TextPos; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "middle", label: "Middle" },
  { value: "bottom", label: "Bottom" },
];

/** Same family as the Card caption look, so a cover and the captions share a voice; the fallbacks are on every computer. */
export const COVER_FONT_FAMILY = '"Inter Tight Variable", "Inter Tight", "Arial Black", Arial, sans-serif';

/** Hilitr's signal red, used when the user has no brand colour. */
export const DEFAULT_ACCENT = "#FF3B1F";
export const HOOK_MAX = 90;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------------------------------------------ colour */

/** "#f80" or "#ff8800" as [r, g, b], or null for anything else. */
export function parseHex(value: string | null | undefined): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((value ?? "").trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** A valid "#rrggbb" in upper case, or `fallback` when the value is not a colour. */
export function normalizeHex(value: string | null | undefined, fallback: string = DEFAULT_ACCENT): string {
  const rgb = parseHex(value);
  return rgb ? `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase() : fallback;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(parseHex(a) ?? [0, 0, 0]);
  const lb = relativeLuminance(parseHex(b) ?? [0, 0, 0]);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const INK_DARK = "#0D0D0D";
const INK_LIGHT = "#FFFFFF";

/** Text colour for a solid box in `bg`: whichever of ink or white reads better on it. */
export function readableInk(bg: string): string {
  return contrastRatio(bg, INK_DARK) >= contrastRatio(bg, INK_LIGHT) ? INK_DARK : INK_LIGHT;
}

/* ------------------------------------------------------------------------------------------------ choosing the frame */

/**
 * Times (seconds of the source) at which to look for a cover frame: the middle of `count` equal slices of the clip, with the
 * first and last few percent left out because those are usually a cut, a fade or a half-blink.
 */
export function candidateTimes(startS: number, endS: number, count = 12): number[] {
  const span = Math.max(0, endS - startS);
  if (span < 1 || count <= 1) return [round3(startS + span / 2)];
  const pad = Math.min(0.5, span * 0.05);
  const from = startS + pad;
  const usable = span - 2 * pad;
  return Array.from({ length: count }, (_, k) => round3(from + (usable * (k + 0.5)) / count));
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Grey levels (0..255) of RGBA pixels. */
export function lumaOf(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = Math.round(0.2126 * rgba[i * 4]! + 0.7152 * rgba[i * 4 + 1]! + 0.0722 * rgba[i * 4 + 2]!);
  return out;
}

/** Variance of the Laplacian: high when edges are crisp, low when the picture is soft or motion-blurred. Only compare frames of the same size. */
export function sharpness(gray: ArrayLike<number>, w: number, h: number): number {
  if (w < 3 || h < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i]! - gray[i - 1]! - gray[i + 1]! - gray[i - w]! - gray[i + w]!;
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Mean brightness 0..1. */
export function meanLuma(gray: ArrayLike<number>): number {
  if (gray.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < gray.length; i++) s += gray[i]!;
  return s / gray.length / 255;
}

export interface FrameStats {
  sharp: number;
  luma: number;
}

export function analyzeFrame(rgba: ArrayLike<number>, w: number, h: number): FrameStats {
  const gray = lumaOf(rgba, w, h);
  return { sharp: sharpness(gray, w, h), luma: meanLuma(gray) };
}

/** 1 for a normally lit picture, falling to 0 for near-black and blown-out frames (fades, flashes). */
export function exposureScore(luma: number): number {
  if (luma <= 0.08 || luma >= 0.93) return 0;
  if (luma < 0.22) return (luma - 0.08) / 0.14;
  if (luma > 0.78) return (0.93 - luma) / 0.15;
  return 1;
}

/**
 * How good the best face in a frame is for a cover, 0..1. A face about a fifth of the frame tall or more is full marks; a tiny
 * one scores less, one almost filling the frame scores less (too close), one cut off by the edge scores half, and a wide-open
 * mouth (mid-word) costs a quarter. Faces come from the same finder the editor uses; a person's stand-in "face" counts too.
 */
export function faceScore(faces: readonly FaceRow[]): number {
  let best = 0;
  for (const [cx, cy, h, mouth] of faces) {
    let s = clamp(h / 0.2, 0, 1);
    if (h > 0.75) s *= 0.6;
    if (cx < 0.08 || cx > 0.92 || cy - h / 2 < 0.01 || cy + h / 2 > 0.99) s *= 0.5;
    if (mouth != null && mouth > 0.45) s *= 0.75;
    best = Math.max(best, s);
  }
  return best;
}

export interface Candidate {
  t: number;
  sharp: number;
  luma: number;
  faces: readonly FaceRow[];
}

/**
 * Score of each candidate, 0..1, in the same order. Sharpness is compared across the candidates (square-rooted so one very
 * crisp frame does not flatten the rest); with a face finder running, the face counts for more than sharpness; black and
 * blown-out frames are scaled down by exposure. Without a face finder only sharpness and exposure count.
 */
export function scoreCandidates(cands: readonly Candidate[], faceFinderRan: boolean): number[] {
  const maxSharp = Math.max(0, ...cands.map((c) => c.sharp));
  return cands.map((c) => {
    const sharpRel = maxSharp > 0 ? Math.sqrt(Math.max(0, c.sharp) / maxSharp) : 0;
    const base = faceFinderRan ? 0.4 * sharpRel + 0.6 * faceScore(c.faces) : sharpRel;
    return exposureScore(c.luma) * base * (0.5 + 0.5 * sharpRel);
  });
}

/** Index of the best candidate (the earliest on a tie), or -1 when there are none. */
export function bestCandidate(cands: readonly Candidate[], faceFinderRan: boolean): number {
  const scores = scoreCandidates(cands, faceFinderRan);
  let best = -1;
  scores.forEach((s, i) => {
    if (best < 0 || s > scores[best]!) best = i;
  });
  return best;
}

/* ------------------------------------------------------------------------------------------------ cropping */

/** The tallest face in the frame (centre x, centre y, height as fractions), or null. */
export function mainFace(faces: readonly FaceRow[]): FaceRow | null {
  let best: FaceRow | null = null;
  for (const f of faces) if (!best || f[2] > best[2]) best = f;
  return best;
}

/**
 * The part of the source frame (in source pixels) that becomes the cover.
 *  - with a face: the crop is placed so the face sits at `targetX` / `targetY` of the cover, and zoomed in (up to 2x) when the
 *    face would otherwise be small, so a wide shot still reads as a person;
 *  - without one: the clip's own crop focus (0..1) and zoom, the same maths the editor's crop rectangle uses.
 */
export function coverCrop(
  srcW: number,
  srcH: number,
  aspect: number,
  opts: { face?: FaceRow | null; focusX?: number; focusY?: number; zoom?: number; targetX?: number; targetY?: number } = {},
): Rect {
  const face = opts.face ?? null;
  let zoom = clamp(opts.zoom ?? 1, 1, 4);
  if (face) {
    const base = cropFractions(srcW, srcH, aspect, 0.5, 0.5, 1);
    const share = face[2] / base.h; // how tall the face is in a cover that is not zoomed
    if (share > 0 && share < 0.22) zoom = Math.max(zoom, Math.min(2, 0.22 / share));
  }
  const f = cropFractions(srcW, srcH, aspect, opts.focusX ?? 0.5, opts.focusY ?? 0.5, zoom);
  const cw = f.w * srcW;
  const ch = f.h * srcH;
  if (!face) return { x: f.x * srcW, y: f.y * srcH, w: cw, h: ch };
  const x = clamp(face[0] * srcW - (opts.targetX ?? 0.5) * cw, 0, srcW - cw);
  const y = clamp(face[1] * srcH - (opts.targetY ?? 0.4) * ch, 0, srcH - ch);
  return { x, y, w: cw, h: ch };
}

/* ------------------------------------------------------------------------------------------------ text fitting */

export type Measure = (text: string, fontPx: number) => number;

/** Hook text as it is drawn: whitespace tidied, capitals for the bold look. */
export function hookWords(text: string, look: CoverLook): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  return (look === "bold" ? t.toUpperCase() : t).split(" ").filter(Boolean);
}

/** Pieces of a single word that is wider than a line, each short enough to fit (at least one character each). */
function breakWord(word: string, maxW: number, fontPx: number, measure: Measure): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of [...word]) {
    if (cur && measure(cur + ch, fontPx) > maxW) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** Greedy line breaking: as many words per line as fit in `maxW`. A word wider than a line is cut into pieces. */
export function wrapWords(words: readonly string[], maxW: number, fontPx: number, measure: Measure): string[][] {
  const space = measure(" ", fontPx);
  const lines: string[][] = [];
  let line: string[] = [];
  let width = 0;
  const push = (w: string) => {
    const wWidth = measure(w, fontPx);
    if (line.length > 0 && width + space + wWidth > maxW) {
      lines.push(line);
      line = [];
      width = 0;
    }
    width += (line.length > 0 ? space : 0) + wWidth;
    line.push(w);
  };
  for (const w of words) {
    if (measure(w, fontPx) > maxW) {
      for (const piece of breakWord(w, maxW, fontPx, measure)) {
        push(piece);
        // a cut piece takes a line of its own so the pieces read as one broken word, not as separate words
        lines.push(line);
        line = [];
        width = 0;
      }
    } else push(w);
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

/** Same number of lines as the greedy wrap, but evened out so the last line is not a lonely word. */
export function balancedWrap(words: readonly string[], maxW: number, fontPx: number, measure: Measure): string[][] {
  const first = wrapWords(words, maxW, fontPx, measure);
  if (first.length < 2) return first;
  let best = first;
  for (let k = 1; k <= 24; k++) {
    const tryW = maxW * (1 - 0.02 * k);
    const next = wrapWords(words, tryW, fontPx, measure);
    if (next.length > first.length) break;
    best = next;
  }
  return best;
}

export interface FitOptions {
  maxW: number;
  maxH: number;
  maxLines: number;
  maxFont: number;
  minFont: number;
  /** Line height as a multiple of the font size. */
  lineHeight: number;
  measure: Measure;
}

export interface FitResult {
  fontPx: number;
  lineHeightPx: number;
  lines: string[][];
  /** True when even the smallest size did not hold the whole line and it ends in an ellipsis. */
  truncated: boolean;
}

function widest(lines: string[][], fontPx: number, measure: Measure): number {
  const space = measure(" ", fontPx);
  return Math.max(0, ...lines.map((l) => l.reduce((s, w, i) => s + measure(w, fontPx) + (i > 0 ? space : 0), 0)));
}

/**
 * The largest font size (from `maxFont` down to `minFont`) at which the hook fits in the box in at most `maxLines` lines.
 * If it does not fit even at the smallest size, the last line that fits ends with an ellipsis, and `truncated` says so.
 */
export function fitHook(words: readonly string[], o: FitOptions): FitResult {
  const heightOk = (n: number, px: number) => n * px * o.lineHeight <= o.maxH + 0.5;
  for (let px = Math.floor(o.maxFont); px >= o.minFont; px -= 2) {
    const lines = wrapWords(words, o.maxW, px, o.measure);
    if (lines.length <= o.maxLines && heightOk(lines.length, px)) {
      return { fontPx: px, lineHeightPx: px * o.lineHeight, lines: balancedWrap(words, o.maxW, px, o.measure), truncated: false };
    }
  }
  const px = o.minFont;
  const all = wrapWords(words, o.maxW, px, o.measure);
  let keep = Math.max(1, Math.min(o.maxLines, Math.floor(o.maxH / (px * o.lineHeight))));
  keep = Math.min(keep, all.length);
  const lines = all.slice(0, keep).map((l) => [...l]);
  const last = lines[lines.length - 1]!;
  let tail = [...last];
  while (tail.length > 0 && widest([[...tail, "…"]], px, o.measure) > o.maxW) tail = tail.slice(0, -1);
  lines[lines.length - 1] = [...tail, "…"];
  return { fontPx: px, lineHeightPx: px * o.lineHeight, lines, truncated: all.length > keep || tail.length < last.length };
}

/**
 * Which word to put in the accent box in the bold look: the first word with a digit, else the longest word of four or more
 * letters (the later one when two tie), else none (-1). Index into the flat word list.
 */
export function emphasisIndex(words: readonly string[]): number {
  const bare = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, "");
  const withDigit = words.findIndex((w) => /\p{N}/u.test(w));
  if (withDigit >= 0) return withDigit;
  let best = -1;
  let bestLen = 4;
  words.forEach((w, i) => {
    const n = bare(w).length;
    if (n >= bestLen) {
      best = i;
      bestLen = n;
    }
  });
  return best;
}

/** The hook line to start from: the first non-empty suggestion, else the clip title, trimmed to the limit on a word boundary. */
export function defaultHook(hooks: readonly string[] | undefined, title: string): string {
  const pick = (hooks ?? []).map((h) => h.trim()).find(Boolean) ?? title.trim();
  return trimHook(pick);
}

export function trimHook(text: string, max = HOOK_MAX): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

/* ------------------------------------------------------------------------------------------------ layout */

export interface HookLayout {
  box: Rect;
  anchor: "top" | "middle" | "bottom";
  maxLines: number;
  maxFont: number;
  minFont: number;
  lineHeight: number;
  /** Dark gradient behind the text: from y0 to y1 across `stops` (offset 0..1, alpha). */
  scrim: { y0: number; y1: number; stops: [number, number][] };
}

// Text zones as fractions of the cover height. Vertical covers keep clear of the top 14% and bottom 22% where Reels, Shorts and
// TikTok put their own buttons and captions; feed shapes can use more of the picture.
const ZONES: Record<CoverAspect, { widthFrac: number; lines: number; y: Record<TextPos, [number, number]> }> = {
  "9:16": { widthFrac: 0.86, lines: 5, y: { top: [0.15, 0.37], middle: [0.38, 0.62], bottom: [0.6, 0.76] } },
  "4:5": { widthFrac: 0.86, lines: 4, y: { top: [0.07, 0.3], middle: [0.36, 0.64], bottom: [0.62, 0.9] } },
  "1:1": { widthFrac: 0.84, lines: 4, y: { top: [0.07, 0.32], middle: [0.34, 0.66], bottom: [0.6, 0.92] } },
  "16:9": { widthFrac: 0.66, lines: 3, y: { top: [0.07, 0.38], middle: [0.31, 0.69], bottom: [0.6, 0.93] } },
};

export function hookLayout(look: CoverLook, aspect: CoverAspect, pos: TextPos, outW: number, outH: number): HookLayout {
  const z = ZONES[aspect];
  const [f0, f1] = z.y[pos];
  const boxW = outW * z.widthFrac;
  const box: Rect = { x: outW * 0.07, y: outH * f0, w: boxW, h: outH * (f1 - f0) };
  const base = Math.min(outW, outH);
  const bold = look === "bold";
  const strength = bold ? 0.78 : 0.55;
  const scrim =
    pos === "bottom"
      ? { y0: Math.max(0, box.y - outH * 0.18), y1: outH, stops: [[0, 0], [1, strength]] as [number, number][] }
      : pos === "top"
        ? { y0: 0, y1: Math.min(outH, box.y + box.h + outH * 0.18), stops: [[0, strength], [1, 0]] as [number, number][] }
        : { y0: Math.max(0, box.y - outH * 0.12), y1: Math.min(outH, box.y + box.h + outH * 0.12), stops: [[0, 0], [0.5, strength * 0.85], [1, 0]] as [number, number][] };
  return {
    box,
    anchor: pos,
    maxLines: z.lines,
    maxFont: base * (bold ? 0.12 : 0.085),
    minFont: base * (bold ? 0.045 : 0.04),
    lineHeight: bold ? 1.12 : 1.2,
    scrim,
  };
}

/* ------------------------------------------------------------------------------------------------ drawing */

export interface CoverDrawParams {
  outW: number;
  outH: number;
  /** Source pixels that become the cover (from `coverCrop`). */
  crop: Rect;
  look: CoverLook;
  aspect: CoverAspect;
  logo?: CoverLogo;
  pos: TextPos;
  hook: string;
  accent: string;
  fontFamily: string;
}

/**
 * Paints the finished cover: the cropped frame, a dark gradient where the text sits, then the hook. Used at preview size and at
 * full size with the same numbers, so the file matches what was on screen. Returns the fit so callers and tests can see it.
 */
export type CoverLogo = {
  image: HTMLImageElement;
  corner: "tl" | "tr" | "bl" | "br";
  size: number;
};

export function drawCover(ctx: CanvasRenderingContext2D, frame: CanvasImageSource, p: CoverDrawParams): FitResult | null {
  const result = drawFrameAndHook(ctx, frame, p);
  if (p.logo) {
    const { image, corner, size } = p.logo;
    const { outW, outH } = p;
    if (image.naturalWidth > 0 && image.naturalHeight > 0 && size > 0) {
      const scale = Math.min(outW * Math.min(size, 0.5) / image.naturalWidth, outH * 0.3 / image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      const pad = Math.min(outW, outH) * 0.04;
      ctx.drawImage(image, corner.endsWith("r") ? outW - pad - w : pad, corner.startsWith("b") ? outH - pad - h : pad, w, h);
    }
  }
  return result;
}

function drawFrameAndHook(ctx: CanvasRenderingContext2D, frame: CanvasImageSource, p: CoverDrawParams): FitResult | null {
  const { outW, outH, crop } = p;
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(frame, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH);

  const words = hookWords(p.hook, p.look);
  if (words.length === 0) {
    ctx.restore();
    return null;
  }
  const L = hookLayout(p.look, p.aspect, p.pos, outW, outH);
  const weight = p.look === "bold" ? 800 : 600;
  const fontOf = (px: number) => `${weight} ${px}px ${p.fontFamily}`;
  const measure: Measure = (text, px) => {
    ctx.font = fontOf(px);
    return ctx.measureText(text).width;
  };

  const g = ctx.createLinearGradient(0, L.scrim.y0, 0, L.scrim.y1);
  for (const [off, a] of L.scrim.stops) g.addColorStop(off, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, L.scrim.y0, outW, L.scrim.y1 - L.scrim.y0);

  const fit = fitHook(words, { maxW: L.box.w, maxH: L.box.h, maxLines: L.maxLines, maxFont: L.maxFont, minFont: L.minFont, lineHeight: L.lineHeight, measure });
  const blockH = fit.lines.length * fit.lineHeightPx;
  const top = L.anchor === "top" ? L.box.y : L.anchor === "bottom" ? L.box.y + L.box.h - blockH : L.box.y + (L.box.h - blockH) / 2;
  const px = fit.fontPx;
  const accent = normalizeHex(p.accent);
  const mark = p.look === "bold" && !fit.truncated ? emphasisIndex(fit.lines.flat()) : -1;

  if (p.look === "clean") {
    const barH = Math.max(4, Math.round(Math.min(outW, outH) * 0.007));
    ctx.fillStyle = accent;
    ctx.fillRect(L.box.x, top - px * 0.5, Math.round(px * 1.6), barH);
  }

  ctx.font = fontOf(px);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const space = measure(" ", px);
  let flat = 0;
  fit.lines.forEach((line, i) => {
    const baseline = top + i * fit.lineHeightPx + (fit.lineHeightPx + px * 0.72) / 2;
    let x = L.box.x;
    for (const word of line) {
      const w = measure(word, px);
      ctx.font = fontOf(px);
      if (flat === mark) {
        const padX = px * 0.16;
        ctx.shadowColor = "transparent";
        ctx.fillStyle = accent;
        roundRect(ctx, x, baseline - px * 0.8, w + padX * 2, px * 0.96, px * 0.12); // the box starts on the line's left edge
        ctx.fill();
        ctx.fillStyle = readableInk(accent);
        ctx.fillText(word, x + padX, baseline);
        x += padX * 2; // the box is wider than the word: the next word starts after it
      } else {
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = px * 0.14;
        ctx.shadowOffsetY = px * 0.04;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(word, x, baseline);
      }
      x += w + space;
      flat++;
    }
  });
  ctx.restore();
  return fit;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ------------------------------------------------------------------------------------------------ files */

/** "hilitr-cover-three-mistakes-9x16.jpg": safe on every file system. */
export function coverFileName(title: string, aspect: CoverAspect): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return `hilitr-cover-${slug || "clip"}-${aspect.replace(":", "x")}.jpg`;
}

/* ------------------------------------------------------------------------------------------------ in the browser */
// Everything below needs a real <video> and canvas. It takes them as arguments and touches no browser global at import time.

const SEEK_TIMEOUT_MS = 12_000;

/** Resolves once the video has a picture to draw (its first frame is loaded). */
export function whenLoaded(video: HTMLVideoElement, signal?: AbortSignal): Promise<void> {
  if (video.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = (err?: Error) => {
      video.removeEventListener("loadeddata", onLoad);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (err) reject(err);
      else resolve();
    };
    const onLoad = () => finish();
    const onError = () => finish(new Error("This browser cannot play this video, so it cannot take a picture from it. Try Chrome or Edge, or a different file."));
    const onAbort = () => finish(new Error("Cancelled"));
    video.addEventListener("loadeddata", onLoad);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
  });
}

/** Moves the video to `t` seconds and resolves when that picture is showing. */
export function seekTo(video: HTMLVideoElement, t: number, signal?: AbortSignal): Promise<void> {
  const target = Math.max(0, Number.isFinite(video.duration) ? Math.min(t, video.duration) : t);
  if (video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - target) < 0.005) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = (err?: Error) => {
      clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error("The video took too long to show that moment.")), SEEK_TIMEOUT_MS);
    const onSeeked = () => finish();
    const onError = () => finish(new Error("The video stopped working while looking for that moment."));
    const onAbort = () => finish(new Error("Cancelled"));
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort);
    video.currentTime = target;
  });
}

export interface ScannedFrame extends Candidate {
  /** A small JPEG of the frame as a data URL, for the strip of choices. */
  thumb: string;
}

const STAT_WIDTH = 320;
const THUMB_WIDTH = 144;

/**
 * Looks at the frame at each time: measures sharpness and brightness on a 320 px copy, asks `findFaces` (if given) who is in it,
 * and keeps a small thumbnail. `faceFinderRan` is false when no finder was given or it failed on every frame.
 */
export async function scanFrames(
  video: HTMLVideoElement,
  times: readonly number[],
  opts: { findFaces?: (v: HTMLVideoElement) => Promise<FaceRow[]>; signal?: AbortSignal; onProgress?: (done: number, total: number) => void },
): Promise<{ frames: ScannedFrame[]; faceFinderRan: boolean }> {
  const sw = video.videoWidth;
  const sh = video.videoHeight;
  if (!sw || !sh) throw new Error("The video has no picture to take frames from.");
  const stat = document.createElement("canvas");
  stat.width = STAT_WIDTH;
  stat.height = Math.max(2, Math.round((STAT_WIDTH * sh) / sw));
  const sctx = stat.getContext("2d", { willReadFrequently: true });
  const thumb = document.createElement("canvas");
  thumb.width = THUMB_WIDTH;
  thumb.height = Math.max(2, Math.round((THUMB_WIDTH * sh) / sw));
  const tctx = thumb.getContext("2d");
  if (!sctx || !tctx) throw new Error("This browser cannot draw pictures, so a cover cannot be made.");
  const frames: ScannedFrame[] = [];
  let finderWorked = false;
  let finderFailed = false;
  for (const [i, t] of times.entries()) {
    if (opts.signal?.aborted) throw new Error("Cancelled");
    await seekTo(video, t, opts.signal);
    sctx.drawImage(video, 0, 0, stat.width, stat.height);
    const { sharp, luma } = analyzeFrame(sctx.getImageData(0, 0, stat.width, stat.height).data, stat.width, stat.height);
    let faces: FaceRow[] = [];
    if (opts.findFaces && !finderFailed) {
      try {
        faces = await opts.findFaces(video);
        finderWorked = true;
      } catch (e) {
        console.warn("Face finder stopped during the cover scan:", e);
        finderFailed = true;
      }
    }
    tctx.drawImage(video, 0, 0, thumb.width, thumb.height);
    frames.push({ t, sharp, luma, faces, thumb: thumb.toDataURL("image/jpeg", 0.65) });
    opts.onProgress?.(i + 1, times.length);
  }
  return { frames, faceFinderRan: finderWorked && !finderFailed };
}
