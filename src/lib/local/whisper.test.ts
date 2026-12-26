import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_REVISIONS, WhisperClient, WhisperPool, blockTimeoutMs } from "./whisper";

/** A stand-in for a web worker that the test drives by hand. */
class FakeWorker {
  static all: FakeWorker[] = [];
  /** What each new worker does when it is sent { type: "load" }. */
  static onLoad: (w: FakeWorker, index: number) => void = (w) => w.reply({ type: "ready" });
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  onmessageerror: ((e: MessageEvent) => void) | null = null;
  sent: Record<string, unknown>[] = [];
  terminated = false;
  readonly index: number;
  constructor(readonly url: string) {
    this.index = FakeWorker.all.length;
    FakeWorker.all.push(this);
  }
  postMessage(msg: Record<string, unknown>) {
    this.sent.push(msg);
    if (msg.type === "load") queueMicrotask(() => !this.terminated && FakeWorker.onLoad(this, this.index));
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: unknown) {
    this.onmessage?.({ data } as MessageEvent);
  }
  crash(message = "out of memory") {
    this.onerror?.({ message, preventDefault: () => undefined } as unknown as ErrorEvent);
  }
}

const audio = (seconds: number) => new Float32Array(seconds * 16000);
const noDownload = () => undefined;
const lastId = (w: FakeWorker) => w.sent.at(-1)!.id;

beforeEach(() => {
  FakeWorker.all = [];
  FakeWorker.onLoad = (w) => w.reply({ type: "ready" });
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("WhisperClient", () => {
  it("loads the pinned model revision", async () => {
    await WhisperClient.boot("wasm", "base", noDownload);
    expect(FakeWorker.all[0]!.sent[0]).toMatchObject({ type: "load", model: "onnx-community/whisper-base_timestamped", revision: MODEL_REVISIONS.base, device: "wasm" });
    for (const rev of Object.values(MODEL_REVISIONS)) expect(rev).toMatch(/^[0-9a-f]{40}$/);
  });

  it("returns the chunks of a finished block", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const w = FakeWorker.all[0]!;
    const run = client.transcribe(audio(2), "en");
    w.reply({ type: "result", id: lastId(w), chunks: [{ start: 0, end: 1, text: "hi" }] });
    await expect(run).resolves.toEqual([{ start: 0, end: 1, text: "hi" }]);
    expect(client.speed).toBeGreaterThan(0);
  });

  it("rejects a block the worker reports as failed, and keeps working", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const w = FakeWorker.all[0]!;
    const bad = client.transcribe(audio(1), null);
    w.reply({ type: "error", id: lastId(w), message: "bad audio" });
    await expect(bad).rejects.toThrow("bad audio");
    expect(client.failure).toBeNull();
    const good = client.transcribe(audio(1), null);
    w.reply({ type: "result", id: lastId(w), chunks: [] });
    await expect(good).resolves.toEqual([]);
  });

  it("rejects every waiting block when the worker crashes after it started, and refuses new ones", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const w = FakeWorker.all[0]!;
    const a = client.transcribe(audio(1), null);
    const b = client.transcribe(audio(1), null);
    w.crash("RuntimeError: memory access out of bounds");
    await expect(a).rejects.toThrow(/crashed.*memory access out of bounds/);
    await expect(b).rejects.toThrow(/crashed/);
    expect(w.terminated).toBe(true);
    expect(client.failure).toBeInstanceOf(Error);
    await expect(client.transcribe(audio(1), null)).rejects.toThrow(/crashed/);
  });

  it("gives a helpful message for a crash with no text", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const run = client.transcribe(audio(1), null);
    FakeWorker.all[0]!.crash("");
    await expect(run).rejects.toThrow(/out of memory/i);
  });

  it("rejects waiting blocks on an unreadable reply (messageerror)", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const run = client.transcribe(audio(1), null);
    FakeWorker.all[0]!.onmessageerror?.({} as MessageEvent);
    await expect(run).rejects.toThrow(/could not read/);
    expect(FakeWorker.all[0]!.terminated).toBe(true);
  });

  it("rejects a block that never gets an answer, and ends the worker", async () => {
    vi.useFakeTimers();
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const run = client.transcribe(audio(10), null);
    const settled = expect(run).rejects.toThrow(/stopped responding/);
    await vi.advanceTimersByTimeAsync(blockTimeoutMs(10) + 1);
    await settled;
    expect(FakeWorker.all[0]!.terminated).toBe(true);
  });

  it("gives longer blocks more time", () => {
    expect(blockTimeoutMs(1)).toBe(180_000);
    expect(blockTimeoutMs(60)).toBeGreaterThan(blockTimeoutMs(10));
  });

  it("dispose rejects waiting blocks with Cancelled", async () => {
    const client = await WhisperClient.boot("wasm", "tiny", noDownload);
    const run = client.transcribe(audio(1), null);
    client.dispose();
    await expect(run).rejects.toThrow("Cancelled");
    await expect(client.transcribe(audio(1), null)).rejects.toThrow("Cancelled");
  });

  it("boot fails with the worker's own message and stops the worker", async () => {
    FakeWorker.onLoad = (w) => w.reply({ type: "error", message: "model missing" });
    await expect(WhisperClient.boot("wasm", "tiny", noDownload)).rejects.toThrow("model missing");
    expect(FakeWorker.all[0]!.terminated).toBe(true);
  });

  it("boot can be cancelled", async () => {
    FakeWorker.onLoad = () => undefined; // never answers
    const ctl = new AbortController();
    const boot = WhisperClient.boot("wasm", "tiny", noDownload, ctl.signal);
    ctl.abort();
    await expect(boot).rejects.toThrow("Cancelled");
    expect(FakeWorker.all[0]!.terminated).toBe(true);
    await expect(WhisperClient.boot("wasm", "tiny", noDownload, ctl.signal)).rejects.toThrow("Cancelled");
    expect(FakeWorker.all).toHaveLength(1); // an already-cancelled boot does not even start a worker
  });
});

describe("WhisperPool.create", () => {
  it("shuts down every worker already started when a later one fails to boot", async () => {
    // worker 0 = GPU (ok), 1 = first CPU (ok), 2 = second CPU (fails), 3 = its retry (fails)
    FakeWorker.onLoad = (w, i) => (i >= 2 ? w.reply({ type: "error", message: "download failed" }) : w.reply({ type: "ready" }));
    await expect(WhisperPool.create({ size: "tiny", useGpu: true, cpuWorkers: 3, onDownload: noDownload })).rejects.toThrow("download failed");
    expect(FakeWorker.all.length).toBeGreaterThanOrEqual(4);
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true);
  });

  it("shuts down a GPU worker that finished booting when the CPU workers fail", async () => {
    FakeWorker.onLoad = (w, i) => (i === 0 ? w.reply({ type: "ready" }) : w.reply({ type: "error", message: "no cpu" }));
    await expect(WhisperPool.create({ size: "tiny", useGpu: true, cpuWorkers: 2, onDownload: noDownload })).rejects.toThrow("no cpu");
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true);
  });

  it("cancels a GPU boot that is still downloading when a CPU worker fails", async () => {
    FakeWorker.onLoad = (w, i) => (i === 0 ? undefined : w.reply({ type: "error", message: "no cpu" }));
    await expect(WhisperPool.create({ size: "tiny", useGpu: true, cpuWorkers: 1, onDownload: noDownload })).rejects.toThrow("no cpu");
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true);
  });

  it("retries a failed CPU boot once and then keeps everything", async () => {
    FakeWorker.onLoad = (w, i) => (i === 0 ? w.reply({ type: "error", message: "flaky" }) : w.reply({ type: "ready" }));
    const pool = await WhisperPool.create({ size: "tiny", useGpu: false, cpuWorkers: 2, onDownload: noDownload });
    expect(pool.cpu).toHaveLength(2);
    expect(pool.gpuClient).toBeNull();
    pool.dispose();
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true);
  });

  it("leaves a GPU worker that cannot start out of the pool", async () => {
    FakeWorker.onLoad = (w, i) => (i === 0 ? w.reply({ type: "error", message: "no webgpu" }) : w.reply({ type: "ready" }));
    const pool = await WhisperPool.create({ size: "tiny", useGpu: true, cpuWorkers: 1, onDownload: noDownload });
    expect(pool.gpuClient).toBeNull();
    expect(pool.gpuError).toBe("no webgpu");
    expect(pool.workerCount).toBe(1);
    pool.dispose();
  });

  it("stops everything when cancelled during the model download", async () => {
    FakeWorker.onLoad = () => undefined; // downloads forever
    const ctl = new AbortController();
    const create = WhisperPool.create({ size: "tiny", useGpu: true, cpuWorkers: 2, onDownload: noDownload }, ctl.signal);
    ctl.abort();
    await expect(create).rejects.toThrow("Cancelled");
    expect(FakeWorker.all.length).toBeGreaterThan(0);
    expect(FakeWorker.all.every((w) => w.terminated)).toBe(true);
  });

  it("a crashed worker makes a run reject instead of hang", async () => {
    const pool = await WhisperPool.create({ size: "tiny", useGpu: false, cpuWorkers: 1, onDownload: noDownload });
    const w = FakeWorker.all[0]!;
    const run = pool.run(audio(1), null);
    await vi.waitFor(() => expect(w.sent.some((m) => m.type === "transcribe")).toBe(true));
    w.crash();
    await expect(run).rejects.toThrow(/crashed/);
    pool.dispose();
  });
});
