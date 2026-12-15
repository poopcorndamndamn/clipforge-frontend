import { api } from "@/lib/api";
import { canonicalYoutubeUrl } from "@/lib/import-link";
import type { Asset } from "@/lib/types";
import { blockingReason, detectCaps } from "./capabilities";
import { HelperError, downloadWithHelper, helperAvailable } from "./helper";
import { type ProbeResult, probeSource } from "./probe";
import { type VideoSource, keepCopy, rememberSource } from "./source";

export interface DeviceVideo {
  asset: Asset;
  src: VideoSource;
  probe: ProbeResult;
}

/**
 * Registers a video that lives only on this device: the browser reads the file, tells the server its details (never the video
 * itself) and remembers the file for this tab. The caller then starts the analysis with `startAnalysis(asset, src, probe)`.
 */
export async function addDeviceVideo(args: { file: File; title: string; projectId: string; keep?: boolean }): Promise<DeviceVideo> {
  const { file, title, projectId, keep } = args;
  const src: VideoSource = { kind: "file", file };
  const probe = await probeSource(src);
  const asset = await api.post<Asset>(`/projects/${projectId}/media/local`, {
    title: title.trim(),
    filename: file.name,
    size_bytes: file.size,
    tags: [],
    duration_s: probe.duration_s,
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    video_codec: probe.video_codec,
    audio_codec: probe.audio_codec,
    has_audio: probe.has_audio,
  });
  if (keep) {
    // The helper's download exists nowhere else, so keep it in the browser: previews must survive a reload.
    if (!(await keepCopy(asset.id, file))) console.warn("This browser would not keep a copy of the video: previews need it selected again after a reload.");
  } else {
    await rememberSource(asset.id, { file });
  }
  return { asset, src, probe };
}

/** True when `link` is a YouTube video, this browser can process video on the device, and the helper is running on this computer. */
export async function canImportOnDevice(link: string): Promise<boolean> {
  if (!canonicalYoutubeUrl(link)) return false;
  if (blockingReason(await detectCaps())) return false;
  // Fresh, not the 5s-cached check: this decides whether THIS import goes on-device or falls back to the server
  // (which, for YouTube, usually fails -- see linkimport.py's friendly_error). A helper that only just started
  // (e.g. right after login) must not be judged by a "not running" result from moments ago.
  return helperAvailable({ fresh: true });
}

/** The fast path for a YouTube link: this computer downloads it and the browser reads it from there. Nothing is uploaded. */
export async function importYoutubeOnDevice(
  link: string,
  projectId: string,
  opts: { title?: string; signal?: AbortSignal; onProgress?: (fraction: number, message: string) => void } = {},
): Promise<DeviceVideo> {
  const url = canonicalYoutubeUrl(link);
  if (!url) throw new HelperError("That is not a link to a single YouTube video.", "unsupported_link");
  const got = await downloadWithHelper(url, { signal: opts.signal, onProgress: opts.onProgress });
  return addDeviceVideo({ file: got.file, title: opts.title?.trim() || got.title, projectId, keep: true });
}
