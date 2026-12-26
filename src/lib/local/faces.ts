/**
 * Finds faces in a clip's frames, on the visitor's own device, so the server can plan a speaker-following crop for videos
 * that never leave the machine. A few frames per second are decoded (WebCodecs), shrunk to at most 854 px, and handed to
 * two small CPU workers: YuNet finds the faces and a face-landmark model measures how open each mouth is. Only face positions
 * and mouth openings (numbers) are sent to the API, which matches the lips to the transcript to find who is speaking.
 */
import { type VideoSource, openInput } from "./source";
import { WorkerCalls } from "./worker-calls";
import { type FaceRow, type ObjectRow, carryForward, liftGrid, withPeople } from "./objects";
import { TH, TW, type Thumb, cutScore, interestMap, thumbFromRgba, toCells } from "./subject";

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
/** People and things are looked for on every 2nd sample at most (about 1.5 times a second), and only while the finder is free. */
const OBJECT_EVERY = 2;
const OBJECT_LONG_SIDE = 480;
/** One picture takes a fraction of a second; a minute without an answer means the worker is stuck. */
const DETECT_TIMEOUT_MS = 60_000;

/** A detector running in its own worker (faces, or people and objects): frames go in as pixels, rows of numbers come out. */
export class ModelWorker<Row> {
  private readonly calls: WorkerCalls<Row[]>;

  private constructor(
    private readonly worker: Worker,
    private readonly reply: "faces" | "objects",
    what: string,
  ) {
    this.calls = new WorkerCalls<Row[]>(worker, `The ${what} worker`);
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; message?: string } & Record<string, unknown>;
      if (m.id === undefined) return;
      if (m.type === this.reply) this.calls.resolve(m.id, (m[this.reply] as Row[] | undefined) ?? []);
      else if (m.type === "error") this.calls.reject(m.id, new Error(m.message ?? "Detection failed"));
    };
  }

  static boot<Row>(url: string, reply: "faces" | "objects", what: string): Promise<ModelWorker<Row>> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(url, { type: "module" });
      worker.onerror = (e) => {
        e.preventDefault();
        worker.terminate();
        reject(new Error(e.message || `The ${what} finder crashed while starting`));
      };
      worker.onmessageerror = () => {
        worker.terminate();
        reject(new Error(`The ${what} finder sent a reply this browser could not read`));
      };
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; message?: string };
        if (m.type === "ready") resolve(new ModelWorker<Row>(worker, reply, what));
        else if (m.type === "error") {
          worker.terminate();
          reject(new Error(m.message ?? `Could not load the ${what} model`));
        }
      };
      worker.postMessage({ type: "load" });
    });
  }

  /** Rejects (never hangs) if the worker crashes, sends an unreadable reply or does not answer within a minute. */
  detect(rgba: ArrayBuffer, w: number, h: number): Promise<Row[]> {
    return this.calls.call((id) => this.worker.postMessage({ type: "detect", id, rgba, w, h }, [rgba]), DETECT_TIMEOUT_MS);
  }

  dispose(): void {
    this.calls.close();
  }
}

const bootFaceWorker = () => ModelWorker.boot<FaceRow>("/local/face.worker.js", "faces", "face");
const bootObjectWorker = () => ModelWorker.boot<ObjectRow>("/local/object.worker.js", "objects", "object");

/** The frame as pixels, shrunk so its long side is at most `longSide` (the object model resizes anyway, so smaller is just faster). */
function shrunkPixels(source: HTMLCanvasElement | OffscreenCanvas | HTMLVideoElement, sw: number, sh: number, longSide: number): { rgba: ArrayBuffer; w: number; h: number } {
  const k = Math.min(1, longSide / Math.max(sw, sh));
  const w = Math.max(32, Math.round(sw * k));
  const h = Math.max(32, Math.round(sh * k));
  const small = new OffscreenCanvas(w, h);
  const ctx = small.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  return { rgba: ctx.getImageData(0, 0, w, h).data.buffer as ArrayBuffer, w, h };
}

/** The sample times for [startS, endS]: evenly spaced, about SAMPLE_HZ per second. */
export function sampleTimes(startS: number, endS: number): number[] {
  const span = Math.max(endS - startS, 0.1);
  const count = Math.max(2, Math.min(MAX_SAMPLES, Math.floor(span * SAMPLE_HZ) + 1));
  return Array.from({ length: count }, (_, k) => Math.round((startS + (span * k) / (count - 1)) * 1000) / 1000);
}

export async function detectFaces(
  src: VideoSource,
  startS: number,
  endS: number,
  opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void; onNote?: (note: string) => void } = {},
): Promise<FaceSamples & { people: number }> {
  const input = await openInput(src);
  const workers: ModelWorker<FaceRow>[] = [];
  let objectWorker: ModelWorker<ObjectRow> | null = null;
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

    // Each worker is recorded the moment it is up, so `finally` shuts down every one that started even if another fails to start.
    const faceBoots = Promise.allSettled(
      Array.from({ length: WORKERS }, () =>
        bootFaceWorker().then((wk) => {
          workers.push(wk);
        }),
      ),
    );
    // The object finder is a bonus: if its model cannot be loaded (offline the first time) the faces still work.
    const objectBoot = bootObjectWorker().catch((e: unknown) => {
      console.warn("Object finder skipped:", e);
      opts.onNote?.("People and objects were not looked for: their model could not be loaded");
      return null;
    });
    const [faceResults, objects] = await Promise.all([faceBoots, objectBoot]);
    objectWorker = objects;
    const faceFailure = faceResults.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (faceFailure) throw faceFailure.reason instanceof Error ? faceFailure.reason : new Error(String(faceFailure.reason));
    const idle = [...workers];
    const objectRows: (ObjectRow[] | undefined)[] = times.map(() => undefined);
    let objectJob: Promise<void> | null = null;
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
      if (objectWorker && !objectJob && i % OBJECT_EVERY === 0) {
        const o = shrunkPixels(frame.canvas as HTMLCanvasElement | OffscreenCanvas, w, h, OBJECT_LONG_SIDE);
        const finder = objectWorker;
        const mine: Promise<void> = finder
          .detect(o.rgba, o.w, o.h)
          .then((rows) => {
            objectRows[i] = rows;
          })
          .catch((e: unknown) => {
            if (!opts.signal?.aborted) console.warn("Object finder failed on one picture:", e); // one bad picture must not stop the clip
          })
          .finally(() => {
            if (objectJob === mine) objectJob = null;
          });
        objectJob = mine;
      }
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
    if (objectJob) await objectJob;
    addActionMaps(samples, thumbs);
    // Fold in what the object finder saw: a stand-in face for a person whose face is hidden, and the action map lifted on subjects.
    let people = 0;
    const around = carryForward(objectRows);
    samples.forEach((sample, i) => {
      const seen = around[i];
      if (!seen) return;
      const before = sample.faces.length;
      sample.faces = withPeople(sample.faces as FaceRow[], seen);
      if (sample.faces.length > before || seen.some((o) => o[0] === "person")) people++;
      const lifted = liftGrid(sample.grid, seen);
      if (lifted) sample.grid = lifted;
    });
    return { width, height, samples, people };
  } finally {
    for (const wk of workers) wk.dispose();
    objectWorker?.dispose();
    input.dispose();
  }
}

/** What one picture holds, for showing on screen: faces (centre x, centre y, height) and things (label, confidence, box), all as fractions. */
export interface FrameFinds {
  faces: FaceRow[];
  objects: ObjectRow[];
}

export interface FrameDetector {
  /** Looks at what the video element shows right now. */
  look(video: HTMLVideoElement): Promise<FrameFinds>;
  dispose(): void;
}

/** One face finder and one object finder, kept running so the editor can show what Hilitr sees while the video plays or is paused. */
export async function bootFrameDetector(): Promise<FrameDetector> {
  const [faceBoot, objectBoot] = await Promise.allSettled([bootFaceWorker(), bootObjectWorker()]);
  if (faceBoot.status !== "fulfilled" || objectBoot.status !== "fulfilled") {
    // One finder started and the other did not: shut the one that started down instead of leaving it running.
    if (faceBoot.status === "fulfilled") faceBoot.value.dispose();
    if (objectBoot.status === "fulfilled") objectBoot.value.dispose();
    const why = faceBoot.status === "rejected" ? faceBoot.reason : objectBoot.status === "rejected" ? objectBoot.reason : null;
    throw why instanceof Error ? why : new Error(String(why ?? "The finders could not start"));
  }
  const faces = faceBoot.value;
  const objects = objectBoot.value;
  return {
    async look(video) {
      if (video.readyState < 2 || !video.videoWidth) return { faces: [], objects: [] };
      const f = shrunkPixels(video, video.videoWidth, video.videoHeight, 640);
      const o = shrunkPixels(video, video.videoWidth, video.videoHeight, OBJECT_LONG_SIDE);
      const [foundFaces, foundObjects] = await Promise.all([faces.detect(f.rgba, f.w, f.h), objects.detect(o.rgba, o.w, o.h)]);
      return { faces: foundFaces, objects: foundObjects };
    },
    dispose() {
      faces.dispose();
      objects.dispose();
    },
  };
}
