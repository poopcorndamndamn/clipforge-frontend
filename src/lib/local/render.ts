/**
 * Cuts, reframes and captions a clip entirely in the browser. Frames are decoded and encoded by WebCodecs, which uses the
 * GPU's media engine where the machine has one; reframing, the blurred background and the burned-in text are composited
 * on a GPU-backed canvas. The finished MP4 is handed back as a Blob for the user to save.
 */
import type { BufferTarget } from "mediabunny";
import type { CaptionLine } from "../captions";
import { type FocusTrack, focusAt } from "../framing";
import { cropFractions } from "../reframe";
import { detectBars } from "./bars";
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
  reframe_mode: "crop" | "blur_fit";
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
  title: string | null;
  fileStem: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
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

function drawTitle(ctx: Ctx2D, text: string, W: number, H: number): void {
  const px = Math.round((60 * W) / 1080);
  ctx.font = `700 ${px}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const lines = wrap(ctx, text, W * 0.82);
  const lh = px * 1.2;
  const pad = px * 0.35;
  const w = Math.min(W * 0.88, Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2);
  const top = H * 0.07;
  ctx.fillStyle = "rgba(10,14,20,0.69)";
  ctx.beginPath();
  ctx.roundRect((W - w) / 2, top, w, lines.length * lh + pad * 2, px * 0.2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  lines.forEach((line, i) => ctx.fillText(line, W / 2, top + pad + lh * i + px * 0.88));
}

export async function renderClip(job: RenderJob): Promise<RenderOutput> {
  const { width: W, height: H } = job.preset;
  const duration = job.end_s - job.start_s;
  if (!(duration > 0)) throw new Error("The clip has no length.");
  // The finished file is assembled in memory before it is saved, so very long clips would exhaust a normal computer.
  if (duration > MAX_CLIP_S) throw new Error(`Clips longer than ${MAX_CLIP_S / 60} minutes cannot be rendered in the browser. Shorten the clip or render it on the server.`);

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("This browser could not create a drawing surface.");
  ctx.imageSmoothingQuality = "high";
  const blurW = Math.max(16, Math.round(W / 12));
  const blurH = Math.max(16, Math.round(H / 12));
  const blurCanvas = job.reframe_mode === "blur_fit" ? new OffscreenCanvas(blurW, blurH) : null;
  const blurCtx = blurCanvas?.getContext("2d", { alpha: false }) ?? null;
  if (blurCtx) blurCtx.imageSmoothingQuality = "high";

  const lines = job.subtitles ? job.layout.filter((l) => l.end > job.start_s && l.start < job.end_s) : [];
  // Timestamps seen by `process` may be relative to the trim start or absolute; the first frame tells which.
  let timeBase: number | null = null;

  const { BufferTarget: Target, Conversion, Mp4OutputFormat, Output, Quality } = await import("mediabunny");
  const input = await openInput(job.src);
  // Black bars baked into the footage must not end up inside the 9:16 window: crop from the real picture only.
  const picture = job.reframe_mode === "crop" ? await detectBars(input, job.start_s, job.end_s).catch(() => null) : null;
  // The video's true picture size. Every crop below is worked out from THIS shape and applied to the frame as fractions, so even
  // if a browser or hardware decoder hands `process` a frame that was already resized to some other shape (a phone's decoder
  // can), the window still lands on the right part of the picture and is drawn back at the right proportions: never squeezed.
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  const trueW = track?.displayWidth || 0;
  const trueH = track?.displayHeight || 0;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new Target() });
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
          const sw = sample.displayWidth; // the frame as it arrived (may not have the video's own shape)
          const sh = sample.displayHeight;
          const vw = trueW || sw; // the shape the picture really has
          const vh = trueH || sh;
          if (job.reframe_mode === "blur_fit" && blurCtx && blurCanvas) {
            const cover = Math.max(blurW / vw, blurH / vh);
            sample.draw(blurCtx, (blurW - vw * cover) / 2, (blurH - vh * cover) / 2, vw * cover, vh * cover);
            ctx.drawImage(blurCanvas, 0, 0, W, H);
            ctx.fillStyle = "rgba(0,0,0,0.28)";
            ctx.fillRect(0, 0, W, H);
            const fit = Math.min(W / vw, H / vh);
            sample.draw(ctx, (W - vw * fit) / 2, (H - vh * fit) / 2, vw * fit, vh * fit);
          } else {
            const at = job.track ? focusAt(job.track, t) : { x: job.focus_x, y: job.focus_y }; // the camera follows the speaker frame by frame
            // Crop in the video's true shape (vw x vh), then map the window onto the frame as fractions (sw x sh).
            const pw = picture ? picture.w * vw : vw;
            const ph = picture ? picture.h * vh : vh;
            const f = cropFractions(pw, ph, W / H, at.x, at.y, job.zoom);
            const fx = (picture ? picture.x : 0) + f.x * (picture ? picture.w : 1);
            const fy = (picture ? picture.y : 0) + f.y * (picture ? picture.h : 1);
            const fw = f.w * (picture ? picture.w : 1);
            const fh = f.h * (picture ? picture.h : 1);
            sample.draw(ctx, fx * sw, fy * sh, fw * sw, fh * sh, 0, 0, W, H);
          }
          const rel = t - job.start_s;
          if (job.title && rel >= 0.2 && rel <= Math.min(3.5, duration)) drawTitle(ctx, job.title, W, H);
          if (lines.length) {
            const line = lines.find((l) => t >= l.start && t < l.end);
            if (line) drawCaptionLine(ctx, line, t, W, H, job.subtitle_size, job.subtitle_position);
          }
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

export async function sha256Hex(blob: Blob): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null; // hashing is optional bookkeeping; the export is still valid without it
  }
}
