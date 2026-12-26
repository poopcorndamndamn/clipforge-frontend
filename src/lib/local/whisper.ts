/**
 * On-device speech-to-text. Each WhisperClient is one worker (/local/whisper.worker.js) running Whisper through
 * transformers.js on either the GPU (WebGPU) or one CPU thread (WebAssembly). A WhisperPool runs several side by side
 * and hands each block of audio to whichever worker is free, so the CPU cores and the GPU all contribute.
 */
import { WorkerCalls } from "./worker-calls";

export type WhisperDevice = "webgpu" | "wasm";
export type WhisperSize = "tiny" | "base" | "small";

export interface WhisperChunk {
  start: number;
  end: number;
  text: string;
}

export interface ModelDownload {
  loadedBytes: number;
  totalBytes: number;
}

// The "_timestamped" exports return attention weights, which is what lets Whisper time every single word (same speed).
const modelId = (size: WhisperSize) => `onnx-community/whisper-${size}_timestamped`;

/** Exact Hugging Face commits of the models above, so an upstream change or removal cannot silently change results or break analysis. Bump on purpose. */
export const MODEL_REVISIONS: Record<WhisperSize, string> = {
  tiny: "517244293732ee2d58139af5814231b7e6830a0d",
  base: "608c49e61301901684bc36cac8f74b95ff6b5a8e",
  small: "65caa70f294b46e1c33ff820aae6b16d048ab818",
};

const WORKER_NAME = "The speech worker";
const cancelled = () => new Error("Cancelled");

/** How long one block may take before the worker is declared stuck: generous (slow laptops, first GPU compile), but never forever. */
export const blockTimeoutMs = (audioSeconds: number) => Math.max(180_000, Math.ceil(audioSeconds) * 10_000);

export class WhisperClient {
  private readonly calls: WorkerCalls<WhisperChunk[]>;
  /** Audio seconds transcribed per wall-clock second, measured on real work (null until the first block finishes). */
  speed: number | null = null;

  private constructor(
    private readonly worker: Worker,
    readonly device: WhisperDevice,
    readonly model: string,
  ) {
    this.calls = new WorkerCalls<WhisperChunk[]>(worker, WORKER_NAME);
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; chunks?: WhisperChunk[]; message?: string };
      if (m.type === "result" && m.id !== undefined) this.calls.resolve(m.id, m.chunks ?? []);
      else if (m.type === "error" && m.id !== undefined) this.calls.reject(m.id, new Error(m.message ?? "Transcription failed"));
    };
  }

  /** Starts a worker and loads the model. Aborting `signal` (or any failure) ends the worker before the promise settles. */
  static boot(device: WhisperDevice, size: WhisperSize, onDownload: (key: string, d: ModelDownload) => void, signal?: AbortSignal): Promise<WhisperClient> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(cancelled());
      const worker = new Worker("/local/whisper.worker.js", { type: "module" });
      const files = new Map<string, { loaded: number; total: number }>();
      const model = modelId(size);
      const key = `${device}:${size}`;
      const onAbort = () => fail("Cancelled");
      const fail = (message: string) => {
        signal?.removeEventListener("abort", onAbort);
        worker.terminate();
        reject(new Error(message));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      worker.onerror = (e) => {
        e.preventDefault();
        fail(e.message || "The speech worker crashed while starting");
      };
      worker.onmessageerror = () => fail("The speech worker sent a reply this browser could not read");
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data as { type: string; file?: string; loaded?: number; total?: number; message?: string };
        if (m.type === "progress" && m.file) {
          files.set(m.file, { loaded: m.loaded ?? 0, total: m.total ?? 0 });
          let loadedBytes = 0;
          let totalBytes = 0;
          for (const f of files.values()) {
            loadedBytes += f.loaded;
            totalBytes += f.total;
          }
          onDownload(key, { loadedBytes, totalBytes });
        } else if (m.type === "ready") {
          signal?.removeEventListener("abort", onAbort);
          resolve(new WhisperClient(worker, device, model));
        } else if (m.type === "error") {
          fail(m.message ?? "Could not load the speech model");
        }
      };
      worker.postMessage({ type: "load", model, revision: MODEL_REVISIONS[size], device });
    });
  }

  /** The reason this worker died (crash, unreadable reply, no answer in time), or null while it works. "Cancelled" after dispose(). */
  get failure(): Error | null {
    return this.calls.failure;
  }

  /** `audio` is 16 kHz mono and is copied, so the caller keeps its own buffer. Times are relative to the start of `audio`.
   * Each chunk is one spoken word with its own start and end. Rejects (never hangs) if the worker dies or stops answering. */
  async transcribe(audio: Float32Array, language: string | null): Promise<WhisperChunk[]> {
    const copy = new Float32Array(audio);
    const seconds = audio.length / 16000;
    const t0 = performance.now();
    const chunks = await this.calls.call((id) => this.worker.postMessage({ type: "transcribe", id, audio: copy, language, words: true }, [copy.buffer]), blockTimeoutMs(seconds));
    this.speed = seconds / Math.max((performance.now() - t0) / 1000, 0.001);
    return chunks;
  }

  dispose(): void {
    this.calls.close();
  }
}

export interface PoolOptions {
  size: WhisperSize;
  /** Try to add a GPU worker. It is only kept if it proves fast enough (see `calibrate`). */
  useGpu: boolean;
  cpuWorkers: number;
  onDownload: (d: ModelDownload) => void;
}

export class WhisperPool {
  private readonly idle: WhisperClient[] = [];
  private readonly waiters: ((c: WhisperClient) => void)[] = [];

  private constructor(
    readonly cpu: WhisperClient[],
    private gpu: WhisperClient | null,
    readonly gpuError: string | null,
  ) {
    this.idle.push(...cpu);
  }

  /**
   * Starts the workers. CPU workers are required; a GPU worker that fails to start is simply left out. If anything required
   * fails (or `signal` aborts) every worker already started is shut down before the error is thrown: nothing is left running.
   */
  static async create(opts: PoolOptions, signal?: AbortSignal): Promise<WhisperPool> {
    const sizes = new Map<string, ModelDownload>();
    const report = (key: string, d: ModelDownload) => {
      sizes.set(key, d);
      let loadedBytes = 0;
      let totalBytes = 0;
      for (const s of sizes.values()) {
        loadedBytes += s.loadedBytes;
        totalBytes += s.totalBytes;
      }
      opts.onDownload({ loadedBytes, totalBytes });
    };
    // Every boot listens to this controller, so one failure can cancel the boots still in flight.
    const stop = new AbortController();
    const relay = () => stop.abort();
    if (signal?.aborted) stop.abort();
    else signal?.addEventListener("abort", relay, { once: true });

    const gpuTry: Promise<WhisperClient | Error> = opts.useGpu
      ? WhisperClient.boot("webgpu", opts.size, report, stop.signal).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))
      : Promise.resolve(new Error("GPU not requested"));
    const started: WhisperClient[] = [];
    // Boot the first CPU worker alone so the runtime and model files are downloaded once and cached; the rest then start
    // from cache. A worker that fails to start gets one more try (a dropped download should not end the whole analysis).
    const bootCpu = async () => {
      try {
        return await WhisperClient.boot("wasm", opts.size, report, stop.signal);
      } catch (e) {
        if (stop.signal.aborted) throw e;
        return WhisperClient.boot("wasm", opts.size, report, stop.signal);
      }
    };
    try {
      // Starting them one after another costs a few seconds but avoids several workers writing the same large file into the
      // browser cache at once, which Chromium can reject (net::ERR_CACHE_WRITE_FAILURE).
      for (let i = 0; i < Math.max(1, opts.cpuWorkers); i++) started.push(await bootCpu());
      const gpu = await gpuTry;
      if (stop.signal.aborted && !(gpu instanceof Error)) {
        gpu.dispose();
        throw cancelled();
      }
      return new WhisperPool(started, gpu instanceof Error ? null : gpu, gpu instanceof Error ? gpu.message : null);
    } catch (e) {
      stop.abort(); // ends a GPU boot that is still downloading
      for (const w of started) w.dispose();
      const gpu = await gpuTry;
      if (!(gpu instanceof Error)) gpu.dispose();
      throw e;
    } finally {
      signal?.removeEventListener("abort", relay);
    }
  }

  get gpuClient(): WhisperClient | null {
    return this.gpu;
  }

  get workerCount(): number {
    return this.cpu.length + (this.gpu ? 1 : 0);
  }

  /**
   * Races the GPU worker against a CPU worker on the same audio. The GPU worker stays in the pool only if it finished
   * within `gpuSlack` times the CPU time (some GPUs, notably older integrated ones, are slower than a CPU thread).
   * Returns the first result, so no audio is transcribed for nothing.
   */
  async calibrate(audio: Float32Array, language: string | null, gpuSlack = 1.0): Promise<{ chunks: WhisperChunk[]; gpuKept: boolean }> {
    const gpu = this.gpu;
    const cpu = this.cpu[0]!;
    if (!gpu) return { chunks: await this.run(audio, language), gpuKept: false };
    this.idle.splice(this.idle.indexOf(cpu), 1);
    const t0 = performance.now();
    const cpuRun = cpu.transcribe(audio, language).then((c) => ({ c, ms: performance.now() - t0 }));
    const gpuRun = gpu.transcribe(audio, language).then((c) => ({ c, ms: performance.now() - t0 }));
    try {
      const [cpuRes, gpuRes] = await Promise.all([cpuRun, gpuRun.catch(() => null)]);
      const gpuKept = gpuRes !== null && gpuRes.ms <= cpuRes.ms * gpuSlack;
      if (!gpuKept) {
        gpu.dispose();
        this.gpu = null;
      } else this.idle.push(gpu);
      return { chunks: gpuRes && gpuRes.ms < cpuRes.ms ? gpuRes.c : cpuRes.c, gpuKept };
    } finally {
      this.release(cpu);
    }
  }

  /** Transcribes on the next free worker (fastest first). Rejects if that worker dies or stops answering. */
  async run(audio: Float32Array, language: string | null): Promise<WhisperChunk[]> {
    const worker = await this.acquire();
    try {
      return await worker.transcribe(audio, language);
    } finally {
      this.release(worker);
    }
  }

  private acquire(): Promise<WhisperClient> {
    if (this.idle.length) {
      this.idle.sort((a, b) => (b.speed ?? 0) - (a.speed ?? 0));
      return Promise.resolve(this.idle.shift()!);
    }
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  private release(w: WhisperClient): void {
    const next = this.waiters.shift();
    if (next) next(w);
    else this.idle.push(w);
  }

  dispose(): void {
    for (const w of this.cpu) w.dispose();
    this.gpu?.dispose();
  }
}
