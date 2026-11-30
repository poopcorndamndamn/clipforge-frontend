/**
 * On-device speech-to-text. Each WhisperClient is one worker (/local/whisper.worker.js) running Whisper through
 * transformers.js on either the GPU (WebGPU) or one CPU thread (WebAssembly). A WhisperPool runs several side by side
 * and hands each block of audio to whichever worker is free, so the CPU cores and the GPU all contribute.
 */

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

type Pending = { resolve: (c: WhisperChunk[]) => void; reject: (e: Error) => void };

// The "_timestamped" exports return attention weights, which is what lets Whisper time every single word (same speed).
const modelId = (size: WhisperSize) => `onnx-community/whisper-${size}_timestamped`;

export class WhisperClient {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private disposed = false;
  /** Audio seconds transcribed per wall-clock second, measured on real work (null until the first block finishes). */
  speed: number | null = null;

  private constructor(
    private readonly worker: Worker,
    readonly device: WhisperDevice,
    readonly model: string,
  ) {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; chunks?: WhisperChunk[]; message?: string };
      if (m.type === "result" && m.id !== undefined) {
        this.pending.get(m.id)?.resolve(m.chunks ?? []);
        this.pending.delete(m.id);
      } else if (m.type === "error" && m.id !== undefined) {
        this.pending.get(m.id)?.reject(new Error(m.message ?? "Transcription failed"));
        this.pending.delete(m.id);
      }
    };
  }

  static boot(device: WhisperDevice, size: WhisperSize, onDownload: (key: string, d: ModelDownload) => void): Promise<WhisperClient> {
    return new Promise((resolve, reject) => {
      const worker = new Worker("/local/whisper.worker.js", { type: "module" });
      const files = new Map<string, { loaded: number; total: number }>();
      const model = modelId(size);
      const key = `${device}:${size}`;
      const fail = (message: string) => {
        worker.terminate();
        reject(new Error(message));
      };
      worker.onerror = (e) => fail(e.message || "The speech worker crashed while starting");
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
          resolve(new WhisperClient(worker, device, model));
        } else if (m.type === "error") {
          fail(m.message ?? "Could not load the speech model");
        }
      };
      worker.postMessage({ type: "load", model, device });
    });
  }

  /** `audio` is 16 kHz mono and is copied, so the caller keeps its own buffer. Times are relative to the start of `audio`.
   * Each chunk is one spoken word with its own start and end. */
  async transcribe(audio: Float32Array, language: string | null): Promise<WhisperChunk[]> {
    if (this.disposed) throw new Error("Cancelled");
    const id = this.nextId++;
    const copy = new Float32Array(audio);
    const t0 = performance.now();
    const chunks = await new Promise<WhisperChunk[]>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ type: "transcribe", id, audio: copy, language, words: true }, [copy.buffer]);
    });
    const seconds = audio.length / 16000;
    this.speed = seconds / Math.max((performance.now() - t0) / 1000, 0.001);
    return chunks;
  }

  dispose(): void {
    this.disposed = true;
    for (const p of this.pending.values()) p.reject(new Error("Cancelled"));
    this.pending.clear();
    this.worker.terminate();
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

  /** Starts the workers in parallel. CPU workers are required; a GPU worker that fails to start is simply left out. */
  static async create(opts: PoolOptions): Promise<WhisperPool> {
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
    const gpuTry: Promise<WhisperClient | Error> = opts.useGpu
      ? WhisperClient.boot("webgpu", opts.size, report).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))
      : Promise.resolve(new Error("GPU not requested"));
    // Boot the first CPU worker alone so the runtime and model files are downloaded once and cached; the rest then start
    // from cache. A worker that fails to start gets one more try (a dropped download should not end the whole analysis).
    const bootCpu = async () => {
      try {
        return await WhisperClient.boot("wasm", opts.size, report);
      } catch {
        return WhisperClient.boot("wasm", opts.size, report);
      }
    };
    // Starting them one after another costs a few seconds but avoids several workers writing the same large file into the
    // browser cache at once, which Chromium can reject (net::ERR_CACHE_WRITE_FAILURE).
    const first = await bootCpu();
    const rest: WhisperClient[] = [];
    for (let i = 1; i < opts.cpuWorkers; i++) rest.push(await bootCpu());
    const gpu = await gpuTry;
    return new WhisperPool([first, ...rest], gpu instanceof Error ? null : gpu, gpu instanceof Error ? gpu.message : null);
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
    const [cpuRes, gpuRes] = await Promise.all([cpuRun, gpuRun.catch(() => null)]);
    const gpuKept = gpuRes !== null && gpuRes.ms <= cpuRes.ms * gpuSlack;
    if (!gpuKept) {
      gpu.dispose();
      this.gpu = null;
    } else this.idle.push(gpu);
    this.release(cpu);
    return { chunks: gpuRes && gpuRes.ms < cpuRes.ms ? gpuRes.c : cpuRes.c, gpuKept };
  }

  /** Transcribes on the next free worker (fastest first). */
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
