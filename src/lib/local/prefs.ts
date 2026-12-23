"use client";

import { useCallback, useEffect, useState } from "react";
import { defaultCpuWorkers } from "./analyze";
import type { WhisperSize } from "./whisper";

export interface LocalPrefs {
  /** "tiny" is fastest; "base" is more accurate and about three times slower on the CPU. */
  /** "auto" picks the model from the speed test: fast on CPU-only machines, more accurate when a GPU is much faster. */
  size: WhisperSize | "auto";
  /** Let the GPU help transcribe. It is used only when it measures faster than a CPU thread. */
  useGpu: boolean;
  cpuWorkers: number;
}

const KEY = "clipforge.local.prefs.v1";

export function defaultPrefs(): LocalPrefs {
  const cores = typeof navigator === "undefined" ? 4 : navigator.hardwareConcurrency || 4;
  return { size: "auto", useGpu: true, cpuWorkers: defaultCpuWorkers(cores) };
}

export function readPrefs(): LocalPrefs {
  const base = defaultPrefs();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<LocalPrefs>;
    return {
      size: p.size === "base" || p.size === "tiny" || p.size === "small" || p.size === "auto" ? p.size : base.size,
      useGpu: typeof p.useGpu === "boolean" ? p.useGpu : base.useGpu,
      cpuWorkers: typeof p.cpuWorkers === "number" ? Math.min(8, Math.max(1, Math.round(p.cpuWorkers))) : base.cpuWorkers,
    };
  } catch {
    return base; // storage blocked or corrupt: fall back to defaults
  }
}

export function useLocalPrefs(): [LocalPrefs, (patch: Partial<LocalPrefs>) => void] {
  const [prefs, setPrefs] = useState<LocalPrefs>(() => defaultPrefs());
  useEffect(() => setPrefs(readPrefs()), []);
  const update = useCallback((patch: Partial<LocalPrefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        console.warn("On-device settings not saved: they apply for this visit only.");
      }
      return next;
    });
  }, []);
  return [prefs, update];
}
