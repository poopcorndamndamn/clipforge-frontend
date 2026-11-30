/** What this visitor's browser and hardware can do. Everything heavy (transcribing, cutting, encoding) runs here. */

export type EncodeMode = "hardware" | "software" | "none";

export interface DeviceCaps {
  /** WebCodecs: needed to decode and encode video on the GPU's media engine. */
  webCodecs: boolean;
  webGpu: boolean;
  /** Human-readable adapter name, when the browser reveals it. */
  gpuName: string | null;
  h264Encode: EncodeMode;
  cores: number;
  /** Approximate RAM in GB (Chromium only, capped at 8 by the browser). */
  memoryGb: number | null;
  /** Chromium can remember a chosen file between visits. */
  fileHandles: boolean;
}

/** Minimal slice of the WebGPU API we touch; avoids depending on @webgpu/types. */
interface GpuAdapterLike {
  info?: { vendor?: string; architecture?: string; device?: string; description?: string };
}
interface NavigatorGpu {
  requestAdapter(): Promise<GpuAdapterLike | null>;
}

async function h264Mode(): Promise<EncodeMode> {
  if (typeof VideoEncoder === "undefined") return "none";
  const base = { codec: "avc1.640028", width: 1280, height: 720, bitrate: 4_000_000, framerate: 30 };
  try {
    if ((await VideoEncoder.isConfigSupported({ ...base, hardwareAcceleration: "prefer-hardware" })).supported) return "hardware";
    if ((await VideoEncoder.isConfigSupported(base)).supported) return "software";
  } catch {
    return "none";
  }
  return "none";
}

async function gpuInfo(): Promise<{ webGpu: boolean; gpuName: string | null }> {
  const gpu = (navigator as Navigator & { gpu?: NavigatorGpu }).gpu;
  if (!gpu) return { webGpu: false, gpuName: null };
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { webGpu: false, gpuName: null };
    const i = adapter.info;
    const name = [i?.vendor, i?.device || i?.architecture || i?.description].filter(Boolean).join(" ").trim();
    return { webGpu: true, gpuName: name || null };
  } catch {
    return { webGpu: false, gpuName: null };
  }
}

let cached: Promise<DeviceCaps> | null = null;

export function detectCaps(): Promise<DeviceCaps> {
  cached ??= (async () => {
    const [gpu, h264] = await Promise.all([gpuInfo(), h264Mode()]);
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      webCodecs: typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined",
      webGpu: gpu.webGpu,
      gpuName: gpu.gpuName,
      h264Encode: h264,
      cores: navigator.hardwareConcurrency || 1,
      memoryGb: nav.deviceMemory ?? null,
      fileHandles: typeof window !== "undefined" && "showOpenFilePicker" in window,
    };
  })();
  return cached;
}

/** Why this device cannot do the job, or null if it can. */
export function blockingReason(caps: DeviceCaps): string | null {
  if (!caps.webCodecs) return "This browser cannot cut video on your device. Use a current version of Chrome, Edge or another Chromium browser.";
  if (caps.h264Encode === "none") return "This browser cannot encode H.264 video, so it cannot make MP4 clips. Use Chrome or Edge.";
  return null;
}

export function describeCaps(caps: DeviceCaps): string {
  const parts = [
    caps.gpuName ?? (caps.webGpu ? "GPU" : "No WebGPU"),
    caps.h264Encode === "hardware" ? "hardware H.264 encode" : caps.h264Encode === "software" ? "software H.264 encode" : "no H.264 encode",
    `${caps.cores} CPU threads`,
  ];
  return parts.join(" · ");
}
