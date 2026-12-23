/**
 * Cuts, reframes and captions a clip entirely in the browser. Frames are decoded and encoded by WebCodecs, which uses the
 * GPU's media engine where the machine has one; reframing, the blurred background and the burned-in text are composited
 * on a GPU-backed canvas. The finished MP4 is handed back as a Blob for the user to save.
 */
import type { BufferTarget, VideoSample } from "mediabunny";
import { CARD_FONT_FAMILY, CARD_SCALE, CARD_TRACKING_EM, CARD_WEIGHT, type CaptionLook, cardTextOn, litRuns } from "../caption-look";
import { BOX, activeIndex, boxColorOf, boxInkOf, boxRect, captionTop, layoutWords, lineVariant, sweepFractions, variantMetrics } from "../caption-geometry";
import type { CaptionLine } from "../captions";
import { type FocusTrack, focusAt } from "../framing";
import { type Layout, PIP_BORDER, effectiveLayout, pipGeometry, stackGeometry } from "../layouts";
import { cropFractions } from "../reframe";
import { detectBars } from "./bars";
import { type RenderExtras, bedAt, gainAt } from "./extras";
import { sha256OfBlob } from "./sha256";
import { type VideoSource, openInput } from "./source";

export interface RenderCue {
  start: number;
  end: number;
  text: string;
}

export interface RenderJob {
  src: VideoSource;
  preset: { id: string; width: number; height: number; fps: number };
  start_s: number;
  end_s: number;
  /** crop, blur_fit, or the split layouts stack / pip (see `../layouts`); stack and pip are drawn as crop for a source that is not wide. */
  reframe_mode: Layout;
  focus_x: number;
  focus_y: number;
  zoom: number;
  /** Camera path [source time, focus_x, focus_y] when the crop follows the speaker; null keeps focus_x/focus_y fixed. */
  track?: FocusTrack | null;
  /** Cues in source time (seconds into the original video). */
  cues: RenderCue[];
  subtitles: boolean;
  subtitle_position: "top" | "middle" | "bottom";
  subtitle_size: number;
  /** Drawable caption lines from the server (style, words per line, colours, animation, emoji). */
  layout: CaptionLine[];
  /** The clip's caption style id ("boxed", "karaoke", "minimal", ...): picks the drawing routine for the newer looks. */
  style?: string | null;
  /** A look this app draws over the layout ("card": the website's boxed capitals), and its box colour. */
  look?: CaptionLook | null;
  lookBox?: string;
  title: string | null;
  fileStem: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** Stretches of the source to keep, joined in order (source seconds). Absent: the clip is the plain range start_s..end_s. */
  keep?: [number, number][] | null;
  /** Where curse words fall in the finished clip (seconds from its start): the voice is replaced by a tone there. */
  bleeps?: [number, number][] | null;
  /** Intro and outro cards, the sound bed (music, voice-over, dub) and B-roll, already loaded. */
  extras?: RenderExtras | null;
  /** The owner's logo, already loaded, and where to put it. */
  logo?: { image: ImageBitmap; corner: "tl" | "tr" | "bl" | "br"; size: number } | null;
}

export interface RenderOutput {
  blob: Blob;
  filename: string;
  duration_s: number;
}

const MAX_CLIP_S = 15 * 60;

type Ctx2D = OffscreenCanvasRenderingContext2D;
const FONT = 'Arial, "Helvetica Neue", Helvetica, sans-serif';

/** Word-wrap `text` to `maxWidth` using the context's current font. */
function wrap(ctx: Ctx2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * Draws one caption line from the server's layout: capitals, key-word colours, glow, and the pop / fade entrance. This is the
 * same layout the FFmpeg renderer turns into subtitles, so on-device and server renders look alike.
 */
/** Loads the Card face before the first frame is drawn, so the render never falls back mid-clip. Cheap when already loaded. */
export async function ensureCardFont(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  await document.fonts.load(`${CARD_WEIGHT} 96px ${CARD_FONT_FAMILY}`).catch(() => undefined);
}

/** Entrance timing shared by every look: pop 72% -> 112% in 110 ms, back to 100% by 210 ms; fade in 140 ms. */
function entrance(line: CaptionLine, t: number): { scale: number; alpha: number } {
  const ms = (t - line.start) * 1000;
  let scale = 1;
  let alpha = 1;
  if (line.anim === "pop" && ms < 210) scale = ms < 110 ? 0.72 + 0.4 * (ms / 110) : 1.12 - 0.12 * ((ms - 110) / 100);
  if (line.anim === "fade" && ms < 140) alpha = Math.max(0, ms / 140);
  return { scale, alpha };
}

/**
 * The Card look: heavy Inter Tight capitals with tight tracking; the lit phrase sits in one solid box in `box` with ink or
 * white text, the rest is white with a soft shadow so it reads on any footage. Drawn with plain fills and one shadow,
 * which a GPU canvas does in well under a millisecond a frame.
 */
function drawCardLine(ctx: Ctx2D, line: CaptionLine, t: number, W: number, H: number, size: number, position: RenderJob["subtitle_position"], box: string): void {
  const px = Math.max(14, Math.round((size * CARD_SCALE * W * line.scale) / 1080));
  ctx.font = `${CARD_WEIGHT} ${px}px ${CARD_FONT_FAMILY}`;
  ctx.letterSpacing = `${(CARD_TRACKING_EM * px).toFixed(2)}px`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const words = line.words.map((w) => (w.emoji ? w.t : w.t.toUpperCase()));
  const space = ctx.measureText(" ").width * 0.9;
  const maxW = W * 0.86;
  type Item = { text: string; width: number; index: number };
  const rows: Item[][] = [[]];
  let rowW = 0;
  words.forEach((text, index) => {
    const width = ctx.measureText(text).width;
    if (rows[rows.length - 1]!.length && rowW + space + width > maxW) {
      rows.push([]);
      rowW = 0;
    }
    rows[rows.length - 1]!.push({ text, width, index });
    rowW += (rowW ? space : 0) + width;
  });
  const lh = px * 1.08;
  const block = rows.length * lh;
  const top = captionTop(H, W, block, position);
  const runs = litRuns(line, t);
  const litAt = new Map<number, number>(); // word index -> run index
  runs.forEach((run, r) => run.forEach((i) => litAt.set(i, r)));
  const ink = cardTextOn(box);
  const pad = px * 0.14;
  const { scale, alpha } = entrance(line, t);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, top + block / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(top + block / 2));
  rows.forEach((row, r) => {
    const total = row.reduce((a, it) => a + it.width, 0) + space * (row.length - 1);
    const y = top + lh * r + px * 0.86;
    let x = (W - total) / 2;
    const xs = row.map((it) => {
      const at = x;
      x += it.width + space;
      return at;
    });
    // boxes first: one per run of lit words on this row
    ctx.fillStyle = box;
    let k = 0;
    while (k < row.length) {
      const run = litAt.get(row[k]!.index);
      if (run === undefined) {
        k++;
        continue;
      }
      let end = k;
      while (end + 1 < row.length && litAt.get(row[end + 1]!.index) === run) end++;
      const x0 = xs[k]! - pad;
      const x1 = xs[end]! + row[end]!.width + pad;
      ctx.beginPath();
      ctx.roundRect(x0, y - px * 0.8, x1 - x0, px * 0.98, px * 0.12);
      ctx.fill();
      k = end + 1;
    }
    // then the words
    row.forEach((it, i) => {
      const lit = litAt.has(it.index);
      if (lit) {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.fillStyle = ink;
      } else {
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = px * 0.22;
        ctx.shadowOffsetY = px * 0.04;
        ctx.fillStyle = "#FFFFFF";
      }
      ctx.fillText(it.text, xs[i]!, y);
    });
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  });
  ctx.restore();
  ctx.letterSpacing = "0px";
}

/**
 * The Boxed look: the whole line is on screen in heavy outlined capitals and the word being spoken sits in a rounded box
 * (the line's box colour, ink or white text on it). The box hops from word to word; the other words never move.
 */
export function drawBoxedLine(ctx: Ctx2D, line: CaptionLine, t: number, W: number, H: number, size: number, position: RenderJob["subtitle_position"]): void {
  const m = variantMetrics("boxed", size, W, line.scale, line);
  ctx.font = `${m.weight} ${m.px}px "Arial Black", Arial, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const lay = layoutWords(line.words.map((w) => w.t), (s) => ctx.measureText(s).width, {
    W, maxW: W * 0.88, space: ctx.measureText(" ").width, lineHeight: m.px * m.lineEm, baseline: m.px * 1.05,
  });
  const top = captionTop(H, W, lay.block, position);
  const lit = activeIndex(line, t);
  const color = boxColorOf(line);
  const ink = boxInkOf(line);
  const rect = lit >= 0 ? boxRect(lay, lit, { px: m.px, top, ...BOX }) : null;
  const { scale, alpha } = entrance(line, t);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, top + lay.block / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(top + lay.block / 2));
  if (rect) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, m.px * 0.18);
    ctx.fill();
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, m.px * m.strokeEm);
  ctx.strokeStyle = "#000";
  for (const row of lay.rows) {
    const y = top + row.baseline;
    for (const w of row.words) {
      if (w.index === lit) {
        ctx.fillStyle = ink;
      } else {
        ctx.strokeText(w.text, w.x, y);
        ctx.fillStyle = "#fff";
      }
      ctx.fillText(w.text, w.x, y);
    }
  }
  ctx.restore();
}

/**
 * The Karaoke look: the whole line is on screen in white and the line's colour fills each word from left to right as it is
 * spoken, so the eye can follow the speaker. Spoken words stay filled until the line changes.
 */
export function drawKaraokeLine(ctx: Ctx2D, line: CaptionLine, t: number, W: number, H: number, size: number, position: RenderJob["subtitle_position"]): void {
  const m = variantMetrics("karaoke", size, W, line.scale, line);
  ctx.font = `${m.weight} ${m.px}px "Arial Black", Arial, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const lay = layoutWords(line.words.map((w) => w.t), (s) => ctx.measureText(s).width, {
    W, maxW: W * 0.88, space: ctx.measureText(" ").width, lineHeight: m.px * m.lineEm, baseline: m.px * 0.9,
  });
  const top = captionTop(H, W, lay.block, position);
  const fill = sweepFractions(line, t);
  const { scale, alpha } = entrance(line, t);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, top + lay.block / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(top + lay.block / 2));
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, m.px * m.strokeEm);
  ctx.strokeStyle = "#000";
  for (const row of lay.rows) {
    const y = top + row.baseline;
    for (const w of row.words) {
      const f = fill[w.index] ?? 0;
      ctx.strokeText(w.text, w.x, y);
      ctx.fillStyle = "#fff";
      ctx.fillText(w.text, w.x, y);
      if (f <= 0) continue;
      ctx.save();
      ctx.beginPath();
      const left = w.x - m.px * 0.1; // a little slack so the outline is not cut at the word's edges
      const right = f >= 1 ? w.x + w.width + m.px * 0.1 : w.x + w.width * f;
      ctx.rect(left, y - m.px * 1.1, right - left, m.px * 1.5);
      ctx.clip();
      ctx.fillStyle = line.hl;
      ctx.fillText(w.text, w.x, y);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * The Minimal look: small regular-weight text as transcribed, a thin outline and a soft shadow, no colour. It animates only
 * if the clip asks for an entrance (the server's ASS does the same).
 */
export function drawMinimalLine(ctx: Ctx2D, line: CaptionLine, t: number, W: number, H: number, size: number, position: RenderJob["subtitle_position"]): void {
  const m = variantMetrics("minimal", size, W, line.scale, line);
  ctx.font = `${m.weight} ${m.px}px ${FONT}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const lay = layoutWords(line.words.map((w) => w.t), (s) => ctx.measureText(s).width, {
    W, maxW: W * 0.8, space: ctx.measureText(" ").width, lineHeight: m.px * m.lineEm, baseline: m.px * 0.95,
  });
  const top = captionTop(H, W, lay.block, position);
  const { scale, alpha } = entrance(line, t);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, top + lay.block / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(top + lay.block / 2));
  ctx.lineJoin = "round";
  ctx.lineWidth = m.strokeEm * m.px;
  ctx.strokeStyle = "rgba(0,0,0,0.85)";
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = m.px * 0.3;
  ctx.shadowOffsetY = m.px * 0.06;
  ctx.fillStyle = "#fff";
  for (const row of lay.rows) {
    for (const w of row.words) {
      if (m.strokeEm > 0) ctx.strokeText(w.text, w.x, top + row.baseline);
      ctx.fillText(w.text, w.x, top + row.baseline);
    }
  }
  ctx.restore();
}

function drawCaptionLine(ctx: Ctx2D, line: CaptionLine, t: number, W: number, H: number, size: number, position: RenderJob["subtitle_position"]): void {
  const px = Math.max(12, Math.round((size * W * line.scale) / 1080));
  ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const space = ctx.measureText(" ").width;
  const maxW = W * 0.88;
  type Item = { w: CaptionLine["words"][number]; width: number; index: number };
  const rows: Item[][] = [[]];
  let rowW = 0;
  line.words.forEach((w, index) => {
    const width = ctx.measureText(w.t).width;
    if (rows[rows.length - 1]!.length && rowW + space + width > maxW) {
      rows.push([]);
      rowW = 0;
    }
    rows[rows.length - 1]!.push({ w, width, index });
    rowW += (rowW ? space : 0) + width;
  });
  const lh = px * 1.18;
  const block = rows.length * lh;
  // Vertical videos keep the bottom fifth clear: Reels and Shorts draw the account name and music bar there.
  const bottom = H / W >= 1.7 ? 0.8 : 0.91;
  const top = position === "top" ? H * 0.12 : position === "middle" ? (H - block) / 2 : H * bottom - block;
  const active = line.mode === "active" ? line.words.findIndex((w) => !w.emoji && t >= w.s && t < w.e) : -1;

  // entrance animation, timed like the ASS tags (pop: 72% -> 112% in 110 ms, back to 100% by 210 ms; fade: 140 ms)
  const ms = (t - line.start) * 1000;
  let scale = 1;
  let alpha = 1;
  if (line.anim === "pop" && ms < 210) scale = ms < 110 ? 0.72 + 0.4 * (ms / 110) : 1.12 - 0.12 * ((ms - 110) / 100);
  if (line.anim === "fade" && ms < 140) alpha = Math.max(0, ms / 140);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, top + block / 2);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -(top + block / 2));
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, px * (line.mode === "keywords" ? 0.22 : 0.16));
  ctx.strokeStyle = "#000";
  rows.forEach((row, r) => {
    const total = row.reduce((a, it) => a + it.width, 0) + space * (row.length - 1);
    let x = (W - total) / 2;
    const y = top + lh * r + px * 0.9;
    for (const it of row) {
      const color = it.w.c ?? (it.index === active ? line.hl : undefined);
      ctx.strokeText(it.w.t, x, y);
      if (color && line.glow && it.w.c) {
        ctx.shadowColor = color;
        ctx.shadowBlur = px * 0.45;
      }
      ctx.fillStyle = color ?? "#fff";
      ctx.fillText(it.w.t, x, y);
      ctx.shadowBlur = 0;
      x += it.width + space;
    }
  });
  ctx.restore();
}

function drawTitle(ctx: Ctx2D, text: string, W: number, H: number, topFrac = 0.07): void {
  const px = Math.round((60 * W) / 1080);
  ctx.font = `700 ${px}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const lines = wrap(ctx, text, W * 0.82);
  const lh = px * 1.2;
  const pad = px * 0.35;
  const w = Math.min(W * 0.88, Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2);
  const top = H * topFrac;
  ctx.fillStyle = "rgba(10,14,20,0.69)";
  ctx.beginPath();
  ctx.roundRect((W - w) / 2, top, w, lines.length * lh + pad * 2, px * 0.2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  lines.forEach((line, i) => ctx.fillText(line, W / 2, top + pad + lh * i + px * 0.88));
}

/** A decoded frame, whichever way it arrived (a `process` sample or a sink canvas). */
export interface FrameSrc {
  w: number;
  h: number;
  drawTo(target: Ctx2D, dx: number, dy: number, dw: number, dh: number): void;
  crop(target: Ctx2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}

function fromSample(s: VideoSample): FrameSrc {
  return {
    w: s.displayWidth,
    h: s.displayHeight,
    drawTo: (t, dx, dy, dw, dh) => s.draw(t, dx, dy, dw, dh),
    crop: (t, sx, sy, sw, sh, dx, dy, dw, dh) => s.draw(t, sx, sy, sw, sh, dx, dy, dw, dh),
  };
}

function fromCanvas(c: HTMLCanvasElement | OffscreenCanvas): FrameSrc {
  return {
    w: c.width,
    h: c.height,
    drawTo: (t, dx, dy, dw, dh) => t.drawImage(c, dx, dy, dw, dh),
    crop: (t, sx, sy, sw, sh, dx, dy, dw, dh) => t.drawImage(c, sx, sy, sw, sh, dx, dy, dw, dh),
  };
}

/** The owner's logo in a corner, kept clear of the bottom fifth that Reels and Shorts cover with their own buttons. */
function drawLogo(ctx: Ctx2D, logo: NonNullable<RenderJob["logo"]>, W: number, H: number): void {
  const w = W * Math.min(Math.max(logo.size, 0.06), 0.4);
  const h = (w * logo.image.height) / Math.max(logo.image.width, 1);
  const side = W * 0.04;
  const top = H * 0.06;
  const x = logo.corner === "tl" || logo.corner === "bl" ? side : W - side - w;
  const y = logo.corner === "tl" || logo.corner === "tr" ? top : H - h - (H / W >= 1.7 ? H * 0.22 : top);
  ctx.drawImage(logo.image, x, y, w, h);
}

/** The small canvas the blurred background is drawn through (downscaled, then stretched back up: a cheap, smooth blur). */
export interface BlurPad {
  canvas: CanvasImageSource;
  ctx: Ctx2D;
  w: number;
  h: number;
}

/** blur_fit: the whole frame over a blurred, darkened copy of itself. `vw` x `vh` is the picture's true shape. */
export function drawBlurFit(ctx: Ctx2D, src: FrameSrc, blur: BlurPad, W: number, H: number, vw: number, vh: number): void {
  const cover = Math.max(blur.w / vw, blur.h / vh);
  src.drawTo(blur.ctx, (blur.w - vw * cover) / 2, (blur.h - vh * cover) / 2, vw * cover, vh * cover);
  ctx.drawImage(blur.canvas, 0, 0, W, H);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(0, 0, W, H);
  const fit = Math.min(W / vw, H / vh);
  src.drawTo(ctx, (W - vw * fit) / 2, (H - vh * fit) / 2, vw * fit, vh * fit);
}

/**
 * A crop of the source with the aspect of the target rectangle, placed by the focus and zoom (the same window maths as crop
 * mode), drawn into (dx, dy, dw, dh). The window is worked out in the picture's true shape and applied to the frame as fractions.
 */
function drawFocus(ctx: Ctx2D, src: FrameSrc, vw: number, vh: number, at: { x: number; y: number }, zoom: number, dx: number, dy: number, dw: number, dh: number): void {
  const f = cropFractions(vw, vh, dw / dh, at.x, at.y, zoom);
  src.crop(ctx, f.x * src.w, f.y * src.h, f.w * src.w, f.h * src.h, dx, dy, dw, dh);
}

/** stack: the whole frame on top (black around it if it does not fill the panel), a close-up at the camera's focus `at` below. */
export function drawStack(ctx: Ctx2D, src: FrameSrc, W: number, H: number, vw: number, vh: number, at: { x: number; y: number }, zoom: number): void {
  const { topH, bottomH, fit } = stackGeometry(W, H, vw, vh);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, topH);
  src.drawTo(ctx, fit.x, fit.y, fit.w, fit.h);
  drawFocus(ctx, src, vw, vh, at, zoom, 0, topH, W, bottomH);
}

/** pip: blur_fit with a square close-up at the camera's focus `at`, its white border drawn over the close-up's edge like the server's. */
export function drawPip(ctx: Ctx2D, src: FrameSrc, blur: BlurPad, W: number, H: number, vw: number, vh: number, at: { x: number; y: number }, zoom: number): void {
  drawBlurFit(ctx, src, blur, W, H, vw, vh);
  const { x, y, size } = pipGeometry(W, H);
  drawFocus(ctx, src, vw, vh, at, zoom, x, y, size, size);
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, size, PIP_BORDER);
  ctx.fillRect(x, y + size - PIP_BORDER, size, PIP_BORDER);
  ctx.fillRect(x, y, PIP_BORDER, size);
  ctx.fillRect(x + size - PIP_BORDER, y, PIP_BORDER, size);
}

interface Compositor {
  /** Draw one finished frame: `t` is the frame's time on the scale captions and camera use, `rel` seconds into the finished clip. */
  frame(src: FrameSrc, t: number, rel: number, base?: (ctx: Ctx2D) => void): void;
}

/** Everything that turns a source frame into a finished one (crop or blurred fit, title, captions, logo), shared by both render paths. */
function createCompositor(job: RenderJob, ctx: Ctx2D, picture: { x: number; y: number; w: number; h: number } | null, trueW: number, trueH: number, duration: number): Compositor {
  const { width: W, height: H } = job.preset;
  const blurW = Math.max(16, Math.round(W / 12));
  const blurH = Math.max(16, Math.round(H / 12));
  const blurCanvas = job.reframe_mode === "blur_fit" || job.reframe_mode === "pip" ? new OffscreenCanvas(blurW, blurH) : null;
  const blurCtx = blurCanvas?.getContext("2d", { alpha: false }) ?? null;
  if (blurCtx) blurCtx.imageSmoothingQuality = "high";
  const blur: BlurPad | null = blurCanvas && blurCtx ? { canvas: blurCanvas, ctx: blurCtx, w: blurW, h: blurH } : null;
  /** Where the crop window points at source time `t`: the camera follows the speaker frame by frame, or stays at the fixed focus. */
  const cameraAt = (t: number) => (job.track ? focusAt(job.track, t) : { x: job.focus_x, y: job.focus_y });
  const lines = job.subtitles ? job.layout.filter((l) => l.end > job.start_s && l.start < job.start_s + duration + 1) : [];
  // the title card sits just under a logo in a top corner, so the two never collide
  let titleTop = 0.07;
  if (job.logo && (job.logo.corner === "tl" || job.logo.corner === "tr")) {
    const logoH = (W * Math.min(Math.max(job.logo.size, 0.06), 0.4) * job.logo.image.height) / Math.max(job.logo.image.width, 1);
    titleTop = Math.max(0.07, 0.06 + logoH / H + 0.015);
  }
  return {
    frame(src, t, rel, base) {
      const sw = src.w; // the frame as it arrived (may not have the video's own shape)
      const sh = src.h;
      const vw = trueW || sw; // the shape the picture really has
      const vh = trueH || sh;
      // stack and pip need a wide source; a portrait or square one is drawn as plain crop
      const mode = effectiveLayout(job.reframe_mode, vw, vh);
      if (base) {
        base(ctx); // a B-roll cutaway replaces the picture; captions, title and logo still go on top
      } else if (mode === "blur_fit" && blur) {
        drawBlurFit(ctx, src, blur, W, H, vw, vh);
      } else if (mode === "stack") {
        drawStack(ctx, src, W, H, vw, vh, cameraAt(t), job.zoom);
      } else if (mode === "pip" && blur) {
        drawPip(ctx, src, blur, W, H, vw, vh, cameraAt(t), job.zoom);
      } else {
        const at = cameraAt(t);
        // Crop in the video's true shape (vw x vh), then map the window onto the frame as fractions (sw x sh).
        const pw = picture ? picture.w * vw : vw;
        const ph = picture ? picture.h * vh : vh;
        const f = cropFractions(pw, ph, W / H, at.x, at.y, job.zoom);
        const fx = (picture ? picture.x : 0) + f.x * (picture ? picture.w : 1);
        const fy = (picture ? picture.y : 0) + f.y * (picture ? picture.h : 1);
        const fw = f.w * (picture ? picture.w : 1);
        const fh = f.h * (picture ? picture.h : 1);
        src.crop(ctx, fx * sw, fy * sh, fw * sw, fh * sh, 0, 0, W, H);
      }
      if (job.title && rel >= 0.2 && rel <= Math.min(3.5, duration)) drawTitle(ctx, job.title, W, H, titleTop);
      if (lines.length) {
        const line = lines.find((l) => t >= l.start && t < l.end);
        if (line && job.look === "card") drawCardLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position, job.lookBox ?? "#FF3B1F");
        else if (line) {
          const variant = lineVariant(line, job.style);
          if (variant === "boxed") drawBoxedLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position);
          else if (variant === "karaoke") drawKaraokeLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position);
          else if (variant === "minimal") drawMinimalLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position);
          else drawCaptionLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position);
        }
      }
      if (job.logo) drawLogo(ctx, job.logo, W, H);
    },
  };
}

/** Renders one clip to an MP4. The job's pictures (logo, cards, B-roll) are released when it ends, however it ends. */
export async function renderClip(job: RenderJob): Promise<RenderOutput> {
  try {
    return await renderUnreleased(job);
  } finally {
    releaseRenderBitmaps(job);
  }
}

async function renderUnreleased(job: RenderJob): Promise<RenderOutput> {
  if (job.keep?.length || job.bleeps?.length || job.extras) return renderEdited(job);
  const { width: W, height: H } = job.preset;
  const duration = job.end_s - job.start_s;
  if (!(duration > 0)) throw new Error("The clip has no length.");
  // The finished file is assembled in memory before it is saved, so very long clips would exhaust a normal computer.
  if (duration > MAX_CLIP_S) throw new Error(`Clips longer than ${MAX_CLIP_S / 60} minutes cannot be rendered in the browser. Shorten the clip or render it on the server.`);

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser could not create a drawing surface.");
  ctx.imageSmoothingQuality = "high";
  // Timestamps seen by `process` may be relative to the trim start or absolute; the first frame tells which.
  let timeBase: number | null = null;

  const { BufferTarget: Target, Conversion, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
  const input = await openInput(job.src);
  // The video's true picture size. Every crop below is worked out from THIS shape and applied to the frame as fractions, so even
  // if a browser or hardware decoder hands `process` a frame that was already resized to some other shape (a phone's decoder
  // can), the window still lands on the right part of the picture and is drawn back at the right proportions: never squeezed.
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  const trueW = track?.displayWidth || 0;
  const trueH = track?.displayHeight || 0;
  // Black bars baked into the footage must not end up inside the 9:16 window: crop from the real picture only.
  const picture = effectiveLayout(job.reframe_mode, trueW, trueH) === "crop" ? await detectBars(input, job.start_s, job.end_s).catch(() => null) : null;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new Target() });
  const compositor = createCompositor(job, ctx, picture, trueW, trueH, duration);
  try {
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: job.start_s, end: job.end_s },
      video: {
        // No width/height/fit here on purpose: mediabunny would squash the whole source frame into W x H BEFORE `process`
        // runs, and the crop below would then cut a window out of an already-squeezed picture (faces came out stretched).
        // `process` receives the frame at its natural size and does the crop and scale itself.
        frameRate: job.preset.fps,
        codec: "avc",
        // 1080-wide presets get the higher bitrate; 720-wide clips look the same on phones at a much smaller size.
        quality: new Quality(W >= 1080 ? "high" : "medium"),
        allowTransformationMetadata: false,
        forceTranscode: true,
        processedWidth: W,
        processedHeight: H,
        process: (sample) => {
          if (timeBase === null) timeBase = sample.timestamp >= job.start_s - 0.5 && job.start_s > 1 ? job.start_s : 0;
          const t = sample.timestamp - timeBase + job.start_s; // source time of this frame
          compositor.frame(fromSample(sample), t, t - job.start_s);
          return canvas;
        },
      },
    });

    if (!conversion.isValid) {
      const why = conversion.discardedTracks.map((d) => d.reason).join(", ");
      throw new Error(`This browser could not set up the render${why ? ` (${why})` : ""}. Try Chrome or Edge.`);
    }
    if (conversion.discardedTracks.some((d) => d.track.type === "audio")) {
      throw new Error("The audio track could not be carried into the MP4 on this browser, so the render was stopped instead of exporting a silent clip.");
    }
    conversion.onProgress = (p) => job.onProgress?.(Math.min(Math.max(p, 0), 1));
    const onAbort = () => void conversion.cancel();
    job.signal?.addEventListener("abort", onAbort, { once: true });
    if (job.signal?.aborted) await conversion.cancel();
    try {
      await conversion.execute();
    } finally {
      job.signal?.removeEventListener("abort", onAbort);
    }
    if (job.signal?.aborted) throw new Error("Cancelled");

    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer || buffer.byteLength === 0) throw new Error("The render produced no data.");
    return { blob: new Blob([buffer], { type: "video/mp4" }), filename: `${job.fileStem}-${job.preset.id}.mp4`, duration_s: duration };
  } finally {
    input.dispose();
  }
}

const FADE_S = 0.012; // a few milliseconds of fade at each join so the sound never clicks
const TONE_HZ = 1000;
const TONE_GAIN = 0.28;
const CHUNK_S = 0.5; // length of the sound pieces written for cards and silent sources

/** A still picture filling the frame with a slow zoom (in on even cutaways, out on odd ones), like the server's B-roll. */
function drawKenBurns(ctx: Ctx2D, img: ImageBitmap, W: number, H: number, progress: number, zoomIn: boolean): void {
  const aspect = W / H;
  const cw = img.width / img.height > aspect ? img.height * aspect : img.width;
  const ch = cw / aspect;
  const z = zoomIn ? 1 + 0.2 * progress : 1.2 - 0.2 * progress;
  const w = cw / z;
  const h = ch / z;
  ctx.drawImage(img, img.width / 2 - w / 2, img.height / 2 - h / 2, w, h, 0, 0, W, H);
}

/**
 * Renders a clip with its stretches joined (cuts), curse words bleeped, and/or extras: intro and outro cards, B-roll cutaways, music,
 * voice-over or dub. The plain path hands mediabunny one continuous range; here every piece is read and written separately so the
 * finished clip has no gap, and the sound is built sample by sample: the original voice (turned down or off where asked), the bleep
 * tone, and the bed. Video is sampled at the preset's frame rate.
 */
async function renderEdited(job: RenderJob): Promise<RenderOutput> {
  const { width: W, height: H, fps } = job.preset;
  const keep: [number, number][] = job.keep?.length ? job.keep : [[job.start_s, job.end_s]];
  const ex = job.extras ?? null;
  const introS = ex?.introS ?? 0;
  const outroS = ex?.outroS ?? 0;
  const mainS = keep.reduce((sum, [a, b]) => sum + (b - a), 0);
  const total = introS + mainS + outroS;
  if (!(mainS > 0)) throw new Error("The clip has no length.");
  if (total > MAX_CLIP_S) throw new Error(`Clips longer than ${MAX_CLIP_S / 60} minutes cannot be rendered in the browser. Shorten the clip or render it on the server.`);

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser could not create a drawing surface.");
  ctx.imageSmoothingQuality = "high";

  const { AudioBufferSink, AudioBufferSource, BufferTarget: Target, CanvasSink, CanvasSource, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
  const input = await openInput(job.src);
  try {
    const vTrack = await input.getPrimaryVideoTrack();
    if (!vTrack) throw new Error("This file has no video track.");
    const picture = effectiveLayout(job.reframe_mode, vTrack.displayWidth, vTrack.displayHeight) === "crop" ? await detectBars(input, keep[0]![0], keep[0]![1]).catch(() => null) : null;
    const aTrack = await input.getPrimaryAudioTrack().catch(() => null);
    const compositor = createCompositor(job, ctx, picture, vTrack.displayWidth, vTrack.displayHeight, mainS);

    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new Target() });
    const vSource = new CanvasSource(canvas, { codec: "avc", quality: new Quality(W >= 1080 ? "high" : "medium") });
    output.addVideoTrack(vSource, { frameRate: fps });
    const bed = ex?.bed ?? null;
    const withSound = !!aTrack || !!bed || (ex?.duck.length ?? 0) > 0;
    const aSource = withSound ? new AudioBufferSource({ codec: "aac", quality: new Quality("high") }) : null;
    if (aSource) output.addAudioTrack(aSource);
    await output.start();

    const vSink = new CanvasSink(vTrack, { poolSize: 4 });
    const aSink = aTrack ? new AudioBufferSink(aTrack) : null;
    const sr = aTrack?.sampleRate ?? bed?.sr ?? 48000;
    const nch = aTrack?.numberOfChannels ?? 2;
    const bleeps = job.bleeps ?? [];
    const duck = ex?.duck ?? [];
    const totalFrames = Math.round(total * fps);
    let doneFrames = 0;
    const aborted = () => job.signal?.aborted === true;
    const tick = () => {
      doneFrames++;
      if (doneFrames % 6 === 0) job.onProgress?.(Math.min(doneFrames / totalFrames, 0.99));
    };

    /** A piece of the finished sound: the original (if any) with its gain and the bleep tone, plus the bed. `finalStart` is on the finished timeline. */
    const soundPiece = (finalStart: number, n: number, orig: AudioBuffer | null, origOffset: number, rangeLen: number, rangeBase: number): AudioBuffer => {
      const out = new AudioBuffer({ length: n, numberOfChannels: nch, sampleRate: sr });
      for (let ch = 0; ch < nch; ch++) {
        const from = orig ? orig.getChannelData(Math.min(ch, orig.numberOfChannels - 1)) : null;
        const to = out.getChannelData(ch);
        for (let i = 0; i < n; i++) {
          const t = finalStart + i / sr;
          let v = 0;
          if (from) {
            const pos = rangeBase + i / sr; // seconds into this kept stretch
            const fade = Math.max(0, Math.min(1, pos / FADE_S, (rangeLen - pos) / FADE_S));
            v = from[origOffset + i]! * fade * gainAt(duck, t);
            const tm = t - introS; // bleeps are on the clip's own timeline
            if (bleeps.length && bleeps.some(([x, y]) => tm >= x && tm < y)) v = Math.sin(2 * Math.PI * TONE_HZ * tm) * TONE_GAIN * fade;
          }
          if (bed) v += bedAt(bed, ch, t);
          to[i] = Math.max(-1, Math.min(1, v));
        }
      }
      return out;
    };

    /** A card shown for `seconds`, from finished-timeline time `from`, with only the bed underneath. */
    const writeCard = async (image: ImageBitmap, from: number, seconds: number): Promise<void> => {
      const video = async () => {
        const first = Math.round(from * fps);
        const last = Math.round((from + seconds) * fps);
        for (let g = first; g < last; g++) {
          if (aborted()) return;
          ctx.drawImage(image, 0, 0, W, H);
          await vSource.add(g / fps, 1 / fps);
          tick();
        }
      };
      const audio = async () => {
        if (!aSource) return;
        for (let t = 0; t < seconds - 1e-6; t += CHUNK_S) {
          if (aborted()) return;
          await aSource.add(soundPiece(from + t, Math.round(Math.min(CHUNK_S, seconds - t) * sr), null, 0, 0, 0));
        }
      };
      await Promise.all([video(), audio()]);
    };

    // one kept stretch of the clip: its frames and its sound are written side by side so neither track runs far ahead of the other
    const writeRange = async (a: number, b: number, mainStart: number): Promise<void> => {
      const finalStart = introS + mainStart;
      const firstFrame = Math.round(finalStart * fps);
      const lastFrame = Math.round((finalStart + (b - a)) * fps);
      const stamps = function* () {
        for (let g = firstFrame; g < lastFrame; g++) yield a + (g / fps - finalStart);
      };
      const video = async () => {
        let g = firstFrame;
        let last: HTMLCanvasElement | OffscreenCanvas | null = null;
        for await (const wc of vSink.canvasesAtTimestamps(stamps())) {
          if (aborted()) return;
          const cur: HTMLCanvasElement | OffscreenCanvas | null = wc ? wc.canvas : last;
          const rel = g / fps - introS; // seconds into the clip itself
          const cut = ex?.broll.findIndex((x) => rel >= x.at && rel < x.at + x.dur) ?? -1;
          const base = cut >= 0 ? (c: Ctx2D) => drawKenBurns(c, ex!.broll[cut]!.image, W, H, (rel - ex!.broll[cut]!.at) / ex!.broll[cut]!.dur, cut % 2 === 0) : undefined;
          if (cur) {
            compositor.frame(fromCanvas(cur), job.start_s + rel, rel, base);
            last = cur;
          } else {
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, W, H);
          }
          await vSource.add(g / fps, 1 / fps);
          g++;
          tick();
        }
      };
      const audio = async () => {
        if (!aSource) return;
        const rangeLen = b - a;
        if (!aSink) {
          for (let t = 0; t < rangeLen - 1e-6; t += CHUNK_S) {
            if (aborted()) return;
            await aSource.add(soundPiece(finalStart + t, Math.round(Math.min(CHUNK_S, rangeLen - t) * sr), null, 0, rangeLen, t));
          }
          return;
        }
        for await (const wb of aSink.buffers(a, b)) {
          if (aborted()) return;
          const src = wb.buffer;
          const s0 = Math.max(0, Math.round((a - wb.timestamp) * src.sampleRate));
          const s1 = Math.min(src.length, Math.round((b - wb.timestamp) * src.sampleRate));
          if (s1 <= s0) continue;
          const base = wb.timestamp + s0 / src.sampleRate - a; // seconds into this stretch of the first sample copied
          await aSource.add(soundPiece(finalStart + base, s1 - s0, src, s0, rangeLen, base));
        }
      };
      await Promise.all([video(), audio()]);
    };

    if (ex?.intro && introS > 0) await writeCard(ex.intro, 0, introS);
    let mainStart = 0;
    for (const [a, b] of keep) {
      if (aborted()) break;
      await writeRange(a, b, mainStart);
      mainStart += b - a;
    }
    if (!aborted() && ex?.outro && outroS > 0) await writeCard(ex.outro, introS + mainS, outroS);
    if (aborted()) {
      await output.cancel();
      throw new Error("Cancelled");
    }
    await output.finalize();
    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer || buffer.byteLength === 0) throw new Error("The render produced no data.");
    job.onProgress?.(1);
    return { blob: new Blob([buffer], { type: "video/mp4" }), filename: `${job.fileStem}-${job.preset.id}.mp4`, duration_s: total };
  } finally {
    input.dispose();
  }
}

/** Offers a Blob to the user as a normal file download. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Files up to this size are hashed natively in one go (fast); bigger ones are hashed slice by slice so no second full copy is made. */
const NATIVE_HASH_MAX = 32 * 1024 * 1024;

export async function sha256Hex(blob: Blob): Promise<string | null> {
  try {
    if (blob.size > NATIVE_HASH_MAX) return await sha256OfBlob(blob);
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) {
    console.warn("Could not hash the finished file:", e);
    return null; // hashing is optional bookkeeping; the export is still valid without it
  }
}

/** Frees the pictures a render job holds (logo, intro and outro cards, B-roll). Safe to call more than once. */
export function releaseRenderBitmaps(job: Pick<RenderJob, "logo" | "extras">): void {
  job.logo?.image.close();
  job.extras?.intro?.close();
  job.extras?.outro?.close();
  for (const b of job.extras?.broll ?? []) b.image.close();
}
