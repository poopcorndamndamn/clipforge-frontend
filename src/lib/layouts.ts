/**
 * Clip layouts (the values of `Clip.reframe_mode`) and their exact geometry. The server renderer (`app/services/layouts.py`)
 * works from the same formulas, so a clip rendered on the device and one rendered by FFmpeg are laid out pixel for pixel alike.
 *
 * W, H = output size (e.g. 1080 x 1920); srcW, srcH = the source frame. Every value is rounded to an even number with
 * `even(x) = 2 * round(x / 2)`. `round` is Math.round (halves go up); the server uses the same rule instead of Python's own
 * rounding, so both agree on ties such as 202.5.
 *
 * - crop:     today's default, the frame is filled with a window that follows the speaker.
 * - blur_fit: the whole frame over a blurred, darkened copy of itself.
 * - stack:    for wide sources. `top_h = even(clamp(round(W * srcH / srcW), round(0.30 H), round(0.56 H)))`.
 *             Top panel (0, 0, W, top_h) holds the whole frame fitted inside (never cropped), centred, black padding.
 *             Bottom panel (0, top_h, W, H - top_h) is a crop with aspect W / (H - top_h) using the same focus, zoom and
 *             speaker-following camera as `crop`.
 * - pip:      `blur_fit` with a square close-up of the speaker on top (same crop and camera rules) in a 4 px white border.
 *             `size = even(round(0.38 W))`, `margin = even(round(0.04 W))`, x = W - size - margin,
 *             y = H - size - even(round(0.28 H)) (it clears two caption lines).
 *
 * stack and pip need a wide source (srcW / srcH >= 1.2); anything narrower is drawn as plain `crop`.
 */

export type Layout = "crop" | "blur_fit" | "stack" | "pip";

export const LAYOUTS: readonly Layout[] = ["crop", "blur_fit", "stack", "pip"];

/** Below this width-to-height ratio a source is not wide enough to split, and stack/pip fall back to crop. */
export const WIDE_MIN_RATIO = 1.2;

/** Width of the white frame around the picture-in-picture window, in output pixels. */
export const PIP_BORDER = 4;

export function isLayout(value: unknown): value is Layout {
  return typeof value === "string" && (LAYOUTS as readonly string[]).includes(value);
}

/** `2 * round(x / 2)`: the nearest even integer (encoders want even sizes). */
export function even(x: number): number {
  return 2 * Math.round(x / 2);
}

/** True when the source is wide enough for stack and pip. Unknown sizes count as not wide. */
export function isWide(srcW: number | null | undefined, srcH: number | null | undefined): boolean {
  if (!srcW || !srcH || srcW <= 0 || srcH <= 0) return false;
  return srcW / srcH >= WIDE_MIN_RATIO;
}

/** The layout that will really be drawn: stack and pip become crop for a source that is not wide. */
export function effectiveLayout(layout: Layout, srcW: number | null | undefined, srcH: number | null | undefined): Layout {
  if ((layout === "stack" || layout === "pip") && !isWide(srcW, srcH)) return "crop";
  return layout;
}

export interface StackGeometry {
  topH: number;
  bottomH: number;
  /** Where the whole source frame sits inside the top panel; what is left of the panel is black. */
  fit: { x: number; y: number; w: number; h: number };
}

/** The stack layout's two panels. */
export function stackGeometry(W: number, H: number, srcW: number, srcH: number): StackGeometry {
  const natural = Math.round((W * srcH) / srcW);
  const topH = even(Math.min(Math.max(natural, Math.round(0.3 * H)), Math.round(0.56 * H)));
  const w = Math.min(W, even((topH * srcW) / srcH));
  const h = Math.min(topH, even((W * srcH) / srcW));
  return { topH, bottomH: H - topH, fit: { x: even((W - w) / 2), y: even((topH - h) / 2), w, h } };
}

export interface PipGeometry {
  x: number;
  y: number;
  size: number;
  margin: number;
}

/** Position and size (outer edge, border included) of the picture-in-picture window. */
export function pipGeometry(W: number, H: number): PipGeometry {
  const size = even(Math.round(0.38 * W));
  const margin = even(Math.round(0.04 * W));
  return { x: W - size - margin, y: H - size - even(Math.round(0.28 * H)), size, margin };
}

export interface Panel {
  /** "full": the whole source frame fitted inside the rectangle (never cropped). "focus": a crop that follows the speaker, filling the rectangle. */
  kind: "full" | "focus";
  x: number;
  y: number;
  w: number;
  h: number;
  /** For "full" panels: what fills the space around the fitted frame. */
  backdrop?: "black" | "blur";
  /** For "focus" panels: a white frame this many output pixels wide, drawn over the picture's edge inside the rectangle. */
  border?: number;
}

/**
 * The composition of one output frame, back to front, in output pixels. The editor preview draws the same panels with CSS
 * (scale every number by previewWidth / W): "full" = the frame with `object-fit: contain` over its backdrop, "focus" = the
 * crop window with `object-fit: cover` positioned by the clip's focus (the aspect of the panel is the crop's aspect).
 */
export function previewPanels(layout: Layout, W: number, H: number, srcW: number | null | undefined, srcH: number | null | undefined): Panel[] {
  const mode = effectiveLayout(layout, srcW, srcH);
  if (mode === "blur_fit") return [{ kind: "full", x: 0, y: 0, w: W, h: H, backdrop: "blur" }];
  if (mode === "stack") {
    const { topH, bottomH } = stackGeometry(W, H, srcW!, srcH!);
    return [
      { kind: "full", x: 0, y: 0, w: W, h: topH, backdrop: "black" },
      { kind: "focus", x: 0, y: topH, w: W, h: bottomH },
    ];
  }
  if (mode === "pip") {
    const p = pipGeometry(W, H);
    return [
      { kind: "full", x: 0, y: 0, w: W, h: H, backdrop: "blur" },
      { kind: "focus", x: p.x, y: p.y, w: p.size, h: p.size, border: PIP_BORDER },
    ];
  }
  return [{ kind: "focus", x: 0, y: 0, w: W, h: H }];
}

export interface LayoutOption {
  value: Layout;
  label: string;
  description: string;
  /** stack and pip only work on wide sources. */
  needsWide: boolean;
}

export const LAYOUT_OPTIONS: readonly LayoutOption[] = [
  { value: "crop", label: "Fill", description: "Fills the frame and keeps the speaker in the middle.", needsWide: false },
  { value: "blur_fit", label: "Whole frame", description: "Shows everything, with a soft blurred copy behind it.", needsWide: false },
  { value: "stack", label: "Stacked", description: "The full shot on top, a close-up of the speaker below.", needsWide: true },
  { value: "pip", label: "Picture in picture", description: "The full shot with a small close-up of the speaker.", needsWide: true },
];

export const NOT_WIDE_HINT = "Needs a wide video: this one will be filled instead";

export const UNKNOWN_SIZE_HINT = "Needs the video's size, which isn't known yet: the preview is filled instead";

/** The hint shown under a layout, or null when the layout works for this source. */
export function layoutHint(layout: Layout, srcW: number | null | undefined, srcH: number | null | undefined): string | null {
  if (layout !== "stack" && layout !== "pip") return null;
  if (!srcW || !srcH) return UNKNOWN_SIZE_HINT;
  return isWide(srcW, srcH) ? null : NOT_WIDE_HINT;
}
