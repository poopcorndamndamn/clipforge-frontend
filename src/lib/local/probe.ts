import { type VideoSource, openInput } from "./source";

export interface ProbeResult {
  duration_s: number;
  width: number;
  height: number;
  fps: number | null;
  video_codec: string | null;
  audio_codec: string | null;
  has_audio: boolean;
}

/** Reads container metadata in the browser. Throws a plain-language Error when the file cannot be used. */
export async function probeSource(src: VideoSource): Promise<ProbeResult> {
  const input = await openInput(src);
  try {
    if (!(await input.canRead())) throw new Error("This file is not a video format the browser can read. MP4, MOV, MKV and WebM work.");
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("This file has no video track.");
    if (!(await video.canDecode())) {
      const codec = (await video.getCodec()) ?? "unknown";
      throw new Error(`This browser cannot decode ${codec} video. Try Chrome or Edge, or convert the file to H.264 MP4.`);
    }
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    if (!(duration > 0)) throw new Error("Could not work out how long this video is.");
    let fps: number | null = null;
    try {
      const stats = await video.computePacketStats(120);
      fps = Number.isFinite(stats.averagePacketRate) ? Math.round(stats.averagePacketRate * 100) / 100 : null;
    } catch {
      fps = null; // frame rate is informational only
    }
    return {
      duration_s: duration,
      width: video.displayWidth,
      height: video.displayHeight,
      fps,
      video_codec: await video.getCodec(),
      audio_codec: audio ? await audio.getCodec() : null,
      has_audio: audio !== null,
    };
  } finally {
    input.dispose();
  }
}
