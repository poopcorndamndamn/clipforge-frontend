import type { DeviceVerdict } from "./benchmark";
import type { LocalPrefs } from "./prefs";
import type { WhisperSize } from "./whisper";

export interface EnginePlan {
  useGpu: boolean;
  size: WhisperSize;
  cpuWorkers: number;
  /** One line shown to the owner: what will be used and why. */
  reason: string;
}

/**
 * Decide how to transcribe on this computer from the saved speed test.
 *
 * - No test, no WebGPU, or a GPU slower than a CPU thread: CPU workers do the work (the GPU is still raced on the first
 *   seconds and dropped if it loses, so an untested machine is never slowed down).
 * - A GPU as fast as a few CPU threads: both work side by side.
 * - A GPU several times faster than a CPU thread: the GPU leads and is given a more accurate model, because the speed
 *   headroom pays for it. One CPU worker stays as a helper.
 */
export function planEngine(prefs: LocalPrefs, verdict: DeviceVerdict | null, webGpu: boolean): EnginePlan {
  const base = { cpuWorkers: prefs.cpuWorkers, useGpu: prefs.useGpu && webGpu };
  const asked: WhisperSize = prefs.size === "auto" ? "tiny" : prefs.size;
  if (!prefs.useGpu || !webGpu) return { ...base, useGpu: false, size: asked, reason: "Using your CPU." };
  if (!verdict || verdict.ratio === null) return { ...base, size: asked, reason: "Trying the graphics card first, and keeping it only if it is faster." };
  if (verdict.ratio < 1) return { ...base, useGpu: false, size: asked, reason: `Your graphics card is ${(1 / verdict.ratio).toFixed(1)}× slower than one CPU thread, so the CPU does the work.` };
  if (verdict.ratio < 4) return { ...base, size: asked, reason: `Graphics card (${verdict.ratio.toFixed(1)}× a CPU thread) and CPU work together.` };
  const size: WhisperSize = prefs.size !== "auto" ? prefs.size : verdict.ratio >= 10 ? "small" : "base";
  return { useGpu: true, size, cpuWorkers: 1, reason: `Your graphics card is ${verdict.ratio.toFixed(1)}× faster than a CPU thread: it leads, with the ${size} model for better accuracy.` };
}
