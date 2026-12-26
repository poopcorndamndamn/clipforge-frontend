/**
 * Finds what is said in a video, entirely on the visitor's device: the audio track is decoded with WebCodecs, resampled,
 * cut into blocks at quiet moments, and transcribed by Whisper on a pool of workers (CPU threads, plus the GPU when it
 * proves faster than a CPU thread). Only the resulting text and timings are sent to the API, which ranks the moments;
 * the audio and video never leave the machine.
 */
import { Resampler16k, SilenceTracker, WHISPER_RATE, mixToMono, quietestCut, rmsDb } from "./audio";
import { type Phrase, groupWords, looksLikeWords } from "./phrases";
import type { ProbeResult } from "./probe";
import { type VideoSource, openInput } from "./source";
import { type ModelDownload, type WhisperChunk, WhisperPool, type WhisperSize } from "./whisper";

export interface LocalSegment {
  start_s: number;
  end_s: number;
  text: string;
  /** Every word with its own start and end, in video time. */
  words?: [number, number, string][];
}

export interface AnalysisResult {
  engine: string;
  language: string;
  segments: LocalSegment[];
  silences: [number, number][];
  scenes: [number, number][];
}

export type AnalysisStage = "model" | "transcribe";

export interface AnalysisOptions {
  /** ISO language code, or "auto". */
  language: string;
  size: WhisperSize;
  /** Try the GPU as well (WebGPU). It is dropped automatically if a CPU thread is faster. */
  useGpu: boolean;
  /** Number of single-thread CPU workers. */
  cpuWorkers: number;
  signal?: AbortSignal;
  onModelDownload?: (d: ModelDownload) => void;
  /** `fraction` is the share of the video's audio already transcribed. */
  onProgress?: (fraction: number, stage: AnalysisStage, detail: string) => void;
}

/** CPU workers to use on this machine: leave headroom for decoding and the page itself. */
export function defaultCpuWorkers(cores: number): number {
  return Math.min(6, Math.max(1, Math.floor(cores / 2)));
}

const MAX_BLOCK_S = 60; // audio per work item at most; Whisper chunks it into 30 s windows internally
const MIN_BLOCK_S = 20;
const SEARCH_S = 6; // look this far either side of the block end for a quiet place to cut
const PROBE_S = 12; // the first speech is transcribed by GPU and CPU at once to decide whether the GPU is worth using
const SPEECH_FLOOR_DB = -52; // below this a stretch is treated as no speech (stops Whisper inventing words)

class Cancelled extends Error {
  constructor() {
    super("Cancelled");
  }
}

function concat(parts: Float32Array[], total: number): Float32Array {
  const out = new Float32Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function analyzeSource(src: VideoSource, probe: ProbeResult, opts: AnalysisOptions): Promise<AnalysisResult> {
  const stop = () => {
    if (opts.signal?.aborted) throw new Cancelled();
  };
  const input = await openInput(src);
  const { AudioBufferSink } = await import("mediabunny");
  let pool: WhisperPool | null = null;
  let disposeOnAbort: (() => void) | null = null;
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !probe.has_audio) return { engine: "none", language: opts.language, segments: [], silences: [], scenes: [] };
    if (!(await track.canDecode())) throw new Error(`This browser cannot decode the ${track.codec ?? "audio"} track of this file.`);

    opts.onProgress?.(0, "model", "Loading the speech model");
    // The signal goes into create(): cancelling during the model download stops the workers that are still starting.
    pool = await WhisperPool.create({ size: opts.size, useGpu: opts.useGpu, cpuWorkers: opts.cpuWorkers, onDownload: (d) => opts.onModelDownload?.(d) }, opts.signal);
    stop();
    const live = pool;
    disposeOnAbort = () => live.dispose();
    opts.signal?.addEventListener("abort", disposeOnAbort, { once: true }); // end in-flight blocks at once
    const language = opts.language === "auto" ? null : opts.language;
    // Short videos get smaller blocks so that every worker has something to do.
    const blockS = Math.min(MAX_BLOCK_S, Math.max(MIN_BLOCK_S, Math.round(probe.duration_s / (pool.workerCount * 2))));

    const segments: LocalSegment[] = [];
    let doneS = 0;
    let failure: Error | null = null;
    const inflight = new Set<Promise<void>>();

    const keep = (chunks: WhisperChunk[], samples: Float32Array, startS: number) => {
      // Word-timed chunks become phrases that carry their words; older phrase-level chunks are kept as they are.
      const phrases: Phrase[] = looksLikeWords(chunks) ? groupWords(chunks) : chunks.map((c) => ({ start: c.start, end: Math.max(c.end, c.start + 0.1), text: c.text, words: [] }));
      for (const c of phrases) {
        const a = Math.max(0, Math.round(c.start * WHISPER_RATE));
        const b = Math.round(Math.max(c.end, c.start + 0.1) * WHISPER_RATE);
        if (rmsDb(samples, a, b) < SPEECH_FLOOR_DB) continue; // hallucinated text over near-silence
        const start = Math.min(startS + c.start, probe.duration_s);
        const end = Math.min(startS + Math.max(c.end, c.start + 0.1), probe.duration_s);
        if (end <= start) continue;
        const words = c.words.map(([s, e, t]): [number, number, string] => [round(Math.min(startS + s, probe.duration_s)), round(Math.min(startS + e, probe.duration_s)), t]);
        segments.push({ start_s: round(start), end_s: round(end), text: c.text, ...(words.length ? { words } : {}) });
      }
      doneS += samples.length / WHISPER_RATE;
      opts.onProgress?.(Math.min(doneS / probe.duration_s, 1), "transcribe", `${segments.length} phrases found`);
    };

    let calibrated = false;
    let gpuKept = false;
    const submit = async (samples: Float32Array, startS: number): Promise<void> => {
      if (rmsDb(samples) <= SPEECH_FLOOR_DB) {
        doneS += samples.length / WHISPER_RATE;
        return; // no speech in this block: nothing to run
      }
      if (!calibrated) {
        calibrated = true;
        const res = await live.calibrate(samples, language);
        gpuKept = res.gpuKept;
        keep(res.chunks, samples, startS);
        return;
      }
      // Keep every worker busy but do not buffer unbounded audio in memory.
      while (inflight.size >= live.workerCount + 1) {
        await Promise.race(inflight);
        if (failure) throw failure;
      }
      const job: Promise<void> = live
        .run(samples, language)
        .then((chunks) => keep(chunks, samples, startS))
        .catch((e: unknown) => {
          failure ??= e instanceof Error ? e : new Error(String(e));
        })
        .finally(() => inflight.delete(job));
      inflight.add(job);
    };

    const resampler = new Resampler16k(track.sampleRate);
    const silence = new SilenceTracker();
    let parts: Float32Array[] = [];
    let held = 0; // samples waiting in `parts`
    let heldFrom = 0; // media time of the first held sample, in seconds
    let started = false;

    const sink = new AudioBufferSink(track);
    for await (const wrapped of sink.buffers()) {
      stop();
      if (failure) throw failure;
      if (!started) {
        started = true;
        heldFrom = Math.max(0, wrapped.timestamp);
      }
      const buf = wrapped.buffer;
      const channels: Float32Array[] = [];
      for (let c = 0; c < buf.numberOfChannels; c++) channels.push(buf.getChannelData(c));
      const own = new Float32Array(resampler.push(mixToMono(channels))); // copy: decoder-owned buffers may be reused
      if (own.length === 0) continue;
      silence.push(own);
      parts.push(own);
      held += own.length;

      const seconds = calibrated ? blockS : PROBE_S;
      const target = seconds * WHISPER_RATE;
      if (held >= target + SEARCH_S * WHISPER_RATE) {
        const all = concat(parts, held);
        const cut = quietestCut(all, seconds - SEARCH_S, seconds + SEARCH_S);
        const block = all.slice(0, cut);
        const rest = all.slice(cut);
        const from = heldFrom;
        parts = [rest];
        held = rest.length;
        heldFrom += cut / WHISPER_RATE;
        await submit(block, from);
      }
    }
    if (held > WHISPER_RATE / 2) await submit(concat(parts, held), heldFrom);
    await Promise.all(inflight);
    stop();
    if (failure) throw failure;
    opts.onProgress?.(1, "transcribe", `${segments.length} phrases found`);

    segments.sort((x, y) => x.start_s - y.start_s);
    // Whisper windows overlap slightly at block edges: trim the earlier phrase so phrases never overlap in time.
    for (let i = 1; i < segments.length; i++) {
      const prev = segments[i - 1]!;
      const cur = segments[i]!;
      if (cur.start_s < prev.end_s && cur.start_s > prev.start_s) prev.end_s = cur.start_s;
    }
    const where = `${gpuKept ? "GPU + " : ""}${live.cpu.length} CPU thread${live.cpu.length === 1 ? "" : "s"}`;
    return {
      engine: `whisper-${opts.size} (${where})`,
      language: opts.language === "auto" ? "en" : opts.language,
      segments,
      silences: silence.finish(),
      scenes: [],
    };
  } finally {
    if (disposeOnAbort) opts.signal?.removeEventListener("abort", disposeOnAbort);
    pool?.dispose();
    input.dispose();
  }
}

export function isCancelled(err: unknown): boolean {
  return err instanceof Cancelled || (err instanceof Error && err.message === "Cancelled");
}

const round = (v: number) => Math.round(v * 100) / 100;
