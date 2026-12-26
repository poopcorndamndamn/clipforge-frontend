"use client";

/**
 * A short, honest speed test of this computer: how fast one CPU thread and the GPU each transcribe a 10 second speech
 * sample, and how fast the browser can encode 1080p video (hardware or software). The result is remembered in this browser
 * and used to decide whether the GPU is worth using, and whether a more accurate model is affordable.
 */
import { WhisperClient } from "./whisper";

export interface DeviceVerdict {
  at: number;
  /** Seconds of audio transcribed per second, GPU (null when WebGPU is missing or failed) and one CPU thread. */
  gpuX: number | null;
  cpuX: number;
  /** gpuX / cpuX: above 1 the GPU is faster than a CPU thread. */
  ratio: number | null;
  /** 1080p frames encoded per second by the browser, and whether that used hardware. */
  encodeFps: number | null;
  encodeHardware: boolean;
  note: string;
}

const KEY = "clipforge.device.verdict.v1";
const SAMPLE_S = 10;

export function readVerdict(): DeviceVerdict | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DeviceVerdict) : null;
  } catch {
    return null;
  }
}

function saveVerdict(v: DeviceVerdict): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    return; // not remembered: the test just has to be run again next time
  }
}

/** 16-bit mono PCM WAV -> Float32 samples. */
function decodeWav(buf: ArrayBuffer): Float32Array {
  const view = new DataView(buf);
  let offset = 12;
  while (offset + 8 < view.byteLength) {
    const id = String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
    const size = view.getUint32(offset + 4, true);
    if (id === "data") {
      const n = Math.floor(Math.min(size, view.byteLength - offset - 8) / 2);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = view.getInt16(offset + 8 + i * 2, true) / 32768;
      return out;
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error("The speech sample is not a valid WAV file.");
}

async function timeTranscribe(client: WhisperClient, audio: Float32Array, runs: number): Promise<number> {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await client.transcribe(audio, "en");
    best = Math.min(best, (performance.now() - t0) / 1000);
  }
  return SAMPLE_S / Math.max(best, 0.001);
}

/** Frames per second the browser encodes at 1080p, preferring hardware, and whether it really was hardware. */
export async function measureEncode(): Promise<{ fps: number | null; hardware: boolean }> {
  if (typeof VideoEncoder === "undefined" || typeof OffscreenCanvas === "undefined") return { fps: null, hardware: false };
  const base = { codec: "avc1.640028", width: 1920, height: 1080, bitrate: 8_000_000, framerate: 30 } as const;
  for (const mode of ["prefer-hardware", "prefer-software"] as const) {
    try {
      if (!(await VideoEncoder.isConfigSupported({ ...base, hardwareAcceleration: mode })).supported) continue;
      const canvas = new OffscreenCanvas(base.width, base.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) return { fps: null, hardware: false };
      let done = 0;
      const enc = new VideoEncoder({ output: () => void done++, error: () => undefined });
      enc.configure({ ...base, hardwareAcceleration: mode });
      const frames = 60;
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) {
        ctx.fillStyle = `hsl(${i * 6}, 70%, 50%)`;
        ctx.fillRect(0, 0, base.width, base.height);
        ctx.fillStyle = "#fff";
        ctx.fillRect((i * 20) % base.width, 200, 300, 300);
        const f = new VideoFrame(canvas, { timestamp: i * 33333 });
        enc.encode(f, { keyFrame: i % 30 === 0 });
        f.close();
        while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 1));
      }
      await enc.flush();
      enc.close();
      return { fps: Math.round((frames / ((performance.now() - t0) / 1000)) * 10) / 10, hardware: mode === "prefer-hardware" };
    } catch {
      continue;
    }
  }
  return { fps: null, hardware: false };
}

export async function benchmarkDevice(onStep: (message: string) => void = () => undefined): Promise<DeviceVerdict> {
  onStep("Loading the test audio");
  const audio = decodeWav(await (await fetch("/local/sample-speech.wav")).arrayBuffer()).subarray(0, SAMPLE_S * 16000);

  onStep("Timing one CPU thread");
  const cpu = await WhisperClient.boot("wasm", "tiny", () => undefined);
  let cpuX: number;
  try {
    cpuX = await timeTranscribe(cpu, new Float32Array(audio), 1);
  } finally {
    cpu.dispose();
  }

  let gpuX: number | null = null;
  let note = "";
  onStep("Timing the graphics card");
  try {
    const gpu = await WhisperClient.boot("webgpu", "tiny", () => undefined);
    try {
      await gpu.transcribe(new Float32Array(audio), "en"); // the first run compiles the GPU programs: not counted
      gpuX = await timeTranscribe(gpu, new Float32Array(audio), 1);
    } finally {
      gpu.dispose();
    }
  } catch (err) {
    note = `The graphics card could not run the speech model (${err instanceof Error ? err.message.slice(0, 120) : "unknown error"}).`;
  }

  onStep("Timing video encoding");
  const enc = await measureEncode();
  const ratio = gpuX === null ? null : gpuX / cpuX;
  const verdict: DeviceVerdict = { at: Date.now(), gpuX, cpuX, ratio, encodeFps: enc.fps, encodeHardware: enc.hardware, note };
  saveVerdict(verdict);
  return verdict;
}
