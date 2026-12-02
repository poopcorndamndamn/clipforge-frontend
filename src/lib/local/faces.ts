/**
 * Finds faces in a clip's frames, on the visitor's own device, so the server can plan a speaker-following crop for videos
 * that never leave the machine. A few frames per second are decoded (WebCodecs), shrunk to at most 854 px, and handed to
 * two small CPU workers: YuNet finds the faces and a face-landmark model measures how open each mouth is. Only face positions
 * and mouth openings (numbers) are sent to the API, which matches the lips to the transcript to find who is speaking.
 */
import { type VideoSource, openInput } from "./source";
import { TH, TW, type Thumb, cutScore, interestMap, thumbFromRgba, toCells } from "./subject";

type FaceRow = [number, number, number, number | null];

export interface FaceSamples {
  width: number;
  height: number;
  /** Each face: centre x, centre y, height (fractions of the frame) and mouth opening (null when it could not be measured). */
  samples: {
    t: number;
    faces: [number, number, number, number | null][];
    /** Where the action is: a 32 x 18 map (0..255, row by row) of what stands out and moves, for shots with nobody speaking. */
    grid?: number[];
    /** 1 or more: this picture is a new shot compared with the previous sample. */
    cut?: number;
  }[];
}

/** The frame shrunk to the small thumbnail the interest map is made from (halved step by step so thin details survive). */
function toThumb(source: HTMLCanvasElement | OffscreenCanvas): Thumb {
  let current: HTMLCanvasElement | OffscreenCanvas = source;
  while (current.width > TW * 2 || current.height > TH * 2) {
    const next = new OffscreenCanvas(Math.max(TW, Math.ceil(current.width / 2)), Math.max(TH, Math.ceil(current.height / 2)));
    const nctx = next.getContext("2d")!;
    nctx.imageSmoothingQuality = "high";
    nctx.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  const small = new OffscreenCanvas(TW, TH);
  const sctx = small.getContext("2d")!;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(current, 0, 0, TW, TH);
  return thumbFromRgba(sctx.getImageData(0, 0, TW, TH).data);
}

/** Interest maps and shot cuts from the thumbnails (movement is measured against the previous sample). */
function addActionMaps(samples: FaceSamples["samples"], thumbs: (Thumb | null)[]): void {
  thumbs.forEach((th, i) => {
    if (!th) return;
    let prev = i > 0 ? (thumbs[i - 1] ?? null) : null;
    if (prev) {
      const cut = cutScore(th, prev);
      samples[i]!.cut = cut;
      if (cut >= 1) prev = null; // nothing to compare with across a cut: this shot's first map uses contrast alone
    }
    samples[i]!.grid = toCells(interestMap(th, prev));
  });
  const first = thumbs[0];
  const second = thumbs[1];
  if (first && second && (samples[1]?.cut ?? 0) < 1) samples[0]!.grid = toCells(interestMap(first, second)); // the first sample borrows the next picture to measure movement
}

const SAMPLE_HZ = 3;
const MAX_SAMPLES = 360;
const WORKERS = 2;
const FRAME_LONG_SIDE = 854;

class FaceWorker {
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (f: FaceRow[]) => void; reject: (e: Error) => void }>();

  private constructor(private readonly worker: Worker) {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; faces?: FaceRow[]; message?: string };
      if (m.id === undefined) return;
      const p = this.pending.get(m.id);
      this.pending.delete(m.id);
      if (m.type === "faces") p?.resolve(m.faces ?? []);
      else if (m.type === "error") p?.reject(new Error(m.message ?? "Face detection failed"));
    };
  }

  static boot(): Promise<FaceWorker> {
    return new Promise((resolve, reject) => {
      const worker = new Worker("/local/face.worker.js", { type: "module" });
      worker.onerror = (e) => {
        worker.terminate();
        reject(new Error(e.message || "The face finder crashed while starting"));
      };
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; message?: string };
        if (m.type === "ready") resolve(new FaceWorker(worker));
        else if (m.type === "error") {
          worker.terminate();
          reject(new Error(m.message ?? "Could not load the face model"));
        }
      };
      worker.postMessage({ type: "load" });
    });
  }

  detect(rgba: ArrayBuffer, w: number, h: number): Promise<FaceRow[]> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ type: "detect", id, rgba, w, h }, [rgba]);
    });
  }

  dispose(): void {
    for (const p of this.pending.values()) p.reject(new Error("Cancelled"));
    this.pending.clear();
    this.worker.terminate();
  }
}

/** The sample times for [startS, endS]: evenly spaced, about SAMPLE_HZ per second. */
export function sampleTimes(startS: number, endS: number): number[] {
  const span = Math.max(endS - startS, 0.1);
  const count = Math.max(2, Math.min(MAX_SAMPLES, Math.floor(span * SAMPLE_HZ) + 1));
  return Array.from({ length: count }, (_, k) => Math.round((startS + (span * k) / (count - 1)) * 1000) / 1000);
}

export async function detectFaces(src: VideoSource, startS: number, endS: number, opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {}): Promise<FaceSamples> {
  const input = await openInput(src);
  const workers: FaceWorker[] = [];
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("This file has no video track.");
    const width = track.displayWidth;
    const height = track.displayHeight;
    const k = Math.min(1, FRAME_LONG_SIDE / Math.max(width, height));
    const w = Math.max(32, Math.round(width * k));
    const h = Math.max(32, Math.round(height * k));
    const { CanvasSink } = await import("mediabunny");
    const sink = new CanvasSink(track, { width: w, height: h, fit: "fill" });
    const times = sampleTimes(startS, endS);

    workers.push(...(await Promise.all(Array.from({ length: WORKERS }, () => FaceWorker.boot()))));
    const idle = [...workers];
    const samples: FaceSamples["samples"] = times.map((t) => ({ t, faces: [] }));
    const thumbs: (Thumb | null)[] = times.map(() => null);
    const running = new Set<Promise<void>>();
    let done = 0;
    let index = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (opts.signal?.aborted) throw new Error("Cancelled");
      const i = index++;
      if (!frame) continue; // no picture at this moment: counts as nobody on screen
      while (idle.length === 0) await Promise.race(running);
      const worker = idle.pop()!;
      const ctx = (frame.canvas as HTMLCanvasElement | OffscreenCanvas).getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      const pixels = ctx.getImageData(0, 0, w, h);
      thumbs[i] = toThumb(frame.canvas as HTMLCanvasElement | OffscreenCanvas);
      const job: Promise<void> = worker
        .detect(pixels.data.buffer as ArrayBuffer, w, h)
        .then((faces) => {
          samples[i]!.faces = faces;
        })
        .finally(() => {
          idle.push(worker);
          running.delete(job);
          opts.onProgress?.(++done / times.length);
        });
      running.add(job);
    }
    await Promise.all(running);
    addActionMaps(samples, thumbs);
    return { width, height, samples };
  } finally {
    for (const wk of workers) wk.dispose();
    input.dispose();
  }
}
