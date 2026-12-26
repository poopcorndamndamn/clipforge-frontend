/**
 * Finds which parts of a video LOOK like what the owner asked for ("clips full of cars"), on the visitor's own device.
 * A frame is taken every couple of seconds, shrunk to 224 px and handed to a small CLIP model (clip.worker.js) together with
 * the request. Each frame is compared with the request AND with a few unrelated pictures, so it only counts as a match when the
 * request beats "some other scene". Only the resulting numbers (one per sampled moment) are sent to the API; no picture is.
 *
 * The wording and the maths mirror backend/app/services/visual.py, so a video gives the same answer wherever it is analysed.
 */
import { type VideoSource, openInput } from "./source";
import { WorkerCalls } from "./worker-calls";

export interface VisualScores {
  topic: string;
  /** Seconds between sampled frames. */
  step: number;
  /** [time in seconds, how well the frame matches, 0 to 1] */
  scores: [number, number][];
}

const MAX_FRAMES = 700;
const CLIP_SCALE = 100;
const WORKERS = 2; // CLIP workers running side by side
const SIZE = 224;
const CONTRAST = [
  "a photo of a person talking to the camera",
  "a photo of a room",
  "a photo of a landscape",
  "a photo of a building",
  "a photo of text on a plain background",
  "a photo of food",
  "a photo of an animal",
  "a blurry dark photo",
];

/** The thing to look for on screen, from a video's saved wishes (nothing for a mood such as "funny", which is only in the words). */
export function topicToSee(prefs: unknown): string | null {
  const p = prefs as { topic?: unknown; mood?: unknown } | null | undefined;
  return p && typeof p.topic === "string" && p.topic.trim() && !p.mood ? p.topic.trim() : null;
}

// Rivals that keep a close-up of a person from counting as "cars" (left out when the request is about people or the inside).
const PEOPLE_RIVALS = [
  "a close up photo of a person's face",
  "a photo of a person sitting inside a car, seen from the inside",
  "a photo of a person walking",
  "a photo of a group of people",
];
const ABOUT_PEOPLE = /(?:person|people|face|faces|man|men|woman|women|guy|guys|girl|girls|driver|drivers|crowd|friends|interior|inside|cabin|dashboard|selfie|portrait)/i;
export const contrastPrompts = (topic: string): string[] => (ABOUT_PEOPLE.test(topic) ? CONTRAST : [...CONTRAST, ...PEOPLE_RIVALS]);

export function requestPrompts(topic: string): string[] {
  const t = topic.replace(/\s+/g, " ").replace(/^[ .,!?"']+|[ .,!?"']+$/g, "");
  return [`a photo of ${t}`, `a video frame full of ${t}`, t];
}

type ClipReply = { embeds?: Float32Array; embed?: Float32Array; dim?: number };

/** No answer for this long means the worker is stuck (a text batch is small, one frame takes well under a second). */
const CALL_TIMEOUT_MS = 120_000;

export class ClipWorker {
  private readonly calls: WorkerCalls<ClipReply>;

  private constructor(private readonly worker: Worker) {
    this.calls = new WorkerCalls<ClipReply>(worker, "The picture worker");
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; message?: string } & ClipReply;
      if (m.id === undefined) return;
      if (m.type === "error") this.calls.reject(m.id, new Error(m.message ?? "The picture model failed"));
      else this.calls.resolve(m.id, m);
    };
  }

  static boot(onDownload?: (loaded: number, total: number) => void): Promise<ClipWorker> {
    return new Promise((resolve, reject) => {
      const worker = new Worker("/local/clip.worker.js", { type: "module" });
      worker.onerror = (e) => {
        e.preventDefault();
        worker.terminate();
        reject(new Error(e.message || "The picture model crashed while starting"));
      };
      worker.onmessageerror = () => {
        worker.terminate();
        reject(new Error("The picture worker sent a reply this browser could not read"));
      };
      const files = new Map<string, { loaded: number; total: number }>();
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; message?: string; file?: string; loaded?: number; total?: number };
        if (m.type === "progress" && m.file) {
          files.set(m.file, { loaded: m.loaded ?? 0, total: m.total ?? 0 });
          let loaded = 0;
          let total = 0;
          for (const f of files.values()) {
            loaded += f.loaded;
            total += f.total;
          }
          onDownload?.(loaded, total);
        } else if (m.type === "ready") resolve(new ClipWorker(worker));
        else if (m.type === "error") {
          worker.terminate();
          reject(new Error(m.message ?? "Could not load the picture model"));
        }
      };
      worker.postMessage({ type: "load" });
    });
  }

  private call(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<ClipReply> {
    return this.calls.call((id) => this.worker.postMessage({ ...msg, id }, transfer), CALL_TIMEOUT_MS);
  }

  async text(texts: string[]): Promise<Float32Array[]> {
    const r = await this.call({ type: "text", texts });
    const dim = r.dim ?? 512;
    return texts.map((_, i) => r.embeds!.slice(i * dim, (i + 1) * dim));
  }

  async image(rgba: ArrayBuffer): Promise<Float32Array> {
    return (await this.call({ type: "image", rgba, w: SIZE, h: SIZE }, [rgba])).embed!;
  }

  dispose(): void {
    this.calls.close();
  }
}

function unit(v: Float32Array): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

/** How well one frame matches the request: the request's softmax share against the unrelated pictures (0 to 1). */
export function matchProbability(frame: Float32Array, request: Float32Array[], contrast: Float32Array[]): number {
  const pos = Math.max(...request.map((r) => dot(frame, r))) * CLIP_SCALE;
  const logits = [pos, ...contrast.map((c) => dot(frame, c) * CLIP_SCALE)];
  const top = Math.max(...logits);
  const exps = logits.map((l) => Math.exp(l - top));
  return exps[0]! / exps.reduce((a, b) => a + b, 0);
}

export async function scoreVisual(
  src: VideoSource,
  duration: number,
  topic: string,
  opts: { signal?: AbortSignal; onProgress?: (fraction: number, detail: string) => void } = {},
): Promise<VisualScores> {
  const input = await openInput(src);
  const workers: ClipWorker[] = [];
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("This file has no video track.");
    const step = Math.max(2, duration / MAX_FRAMES);
    const times: number[] = [];
    for (let t = step / 2; t < duration; t += step) times.push(Math.round(t * 100) / 100);
    if (times.length === 0) times.push(Math.max(0, duration / 2));

    const report = (loaded: number, total: number) => opts.onProgress?.(0, total ? `Downloading the picture model (first time only): ${Math.round((loaded / total) * 100)}%` : "Starting the picture model");
    workers.push(await ClipWorker.boot(report)); // the first worker downloads the weights, the second reads them from the cache
    while (workers.length < WORKERS) workers.push(await ClipWorker.boot());
    if (opts.signal?.aborted) throw new Error("Cancelled");
    const [request, contrast] = await Promise.all([workers[0]!.text(requestPrompts(topic)), workers[0]!.text(contrastPrompts(topic))]);
    const req = request.map(unit);
    const con = contrast.map(unit);

    const { CanvasSink } = await import("mediabunny");
    const sink = new CanvasSink(track, { width: SIZE, height: SIZE, fit: "cover" });
    const scores: [number, number][] = times.map((t) => [t, 0]);
    const idle = [...workers];
    const running = new Set<Promise<void>>();
    let done = 0;
    let index = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (opts.signal?.aborted) throw new Error("Cancelled");
      const i = index++;
      if (!frame) continue;
      while (idle.length === 0) await Promise.race(running);
      const worker = idle.pop()!;
      const ctx = (frame.canvas as HTMLCanvasElement | OffscreenCanvas).getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
      const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
      const job: Promise<void> = worker
        .image(pixels.data.buffer as ArrayBuffer)
        .then((e) => {
          scores[i]![1] = Math.round(matchProbability(unit(e), req, con) * 10000) / 10000;
        })
        .finally(() => {
          idle.push(worker);
          running.delete(job);
          opts.onProgress?.(++done / times.length, `Looking for “${topic}” on screen`);
        });
      running.add(job);
    }
    await Promise.all(running);
    return { topic, step, scores };
  } finally {
    for (const w of workers) w.dispose();
    input.dispose();
  }
}
