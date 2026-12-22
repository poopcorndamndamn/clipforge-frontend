/**
 * Speaker-following crop. The server (or, for videos kept on the device, a plan made from face detections made here)
 * decides how a clip should be framed: a camera path as [source time, focus_x, focus_y] points. The editor preview and the
 * on-device renderer read the path with `focusAt`, the same interpolation the server's renderer uses.
 */
export type FocusTrack = ReadonlyArray<readonly [number, number, number]>;

export interface FramingInfo {
  mode: "follow" | "static" | "none";
  note?: string;
  face_share?: number;
  track?: number[][];
}

/** Focus (0..1 across the crop's travel) at source time `t`; holds the first or last value outside the path. */
export function focusAt(track: FocusTrack, t: number): { x: number; y: number } {
  const n = track.length;
  if (n === 0) return { x: 0.5, y: 0.5 };
  const first = track[0]!;
  const last = track[n - 1]!;
  if (t <= first[0]) return { x: first[1], y: first[2] };
  if (t >= last[0]) return { x: last[1], y: last[2] };
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid]![0] <= t) lo = mid;
    else hi = mid;
  }
  const a = track[lo]!;
  const b = track[hi]!;
  const k = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0;
  return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k };
}

/**
 * The path to play for a clip, or null when the crop should stay where it is. Every layout with a crop or close-up follows
 * (crop, stack, pip); blur_fit shows the whole frame, so it has no camera. Following ends the moment the owner
 * changes the crop by hand (`manual` = the draft's focus, zoom or mode differs from what the analysis was made for).
 */
export function activeTrack(framing: FramingInfo | null | undefined, reframeMode: string, manual: boolean): FocusTrack | null {
  if (!framing || framing.mode !== "follow" || reframeMode === "blur_fit" || manual) return null;
  const track = framing.track ?? [];
  return track.length >= 2 ? (track as unknown as FocusTrack) : null;
}
