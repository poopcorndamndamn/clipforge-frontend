"use client";

import { type RefObject, useEffect, useRef } from "react";
import { runCloseUp } from "@/lib/close-up";
import type { FocusTrack } from "@/lib/framing";
import type { Panel } from "@/lib/layouts";

/**
 * The close-up of the stack and pip layouts in the editor preview, copied from the preview's own video. `panel` is in the
 * pixels of a 1080-wide output and `scale` turns those into screen pixels.
 */
export function LayoutCloseUp({
  video,
  panel,
  scale,
  track,
  focusX,
  focusY,
  zoom,
}: {
  video: RefObject<HTMLVideoElement | null>;
  panel: Panel;
  scale: number;
  track: FocusTrack | null;
  focusX: number;
  focusY: number;
  zoom: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const density = scale * Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(2, Math.round(panel.w * density));
  const height = Math.max(2, Math.round(panel.h * density));
  const aspect = panel.w / panel.h;
  const border = (panel.border ?? 0) / panel.w;

  useEffect(() => {
    if (!video.current || !canvas.current) return;
    // Set here rather than as attributes: giving a canvas a size wipes it, so sizing and drawing stay together.
    canvas.current.width = width;
    canvas.current.height = height;
    return runCloseUp(video.current, canvas.current, { track, focusX, focusY, zoom, aspect, border });
  }, [video, track, focusX, focusY, zoom, aspect, border, width, height]);

  return (
    <canvas
      ref={canvas}
      aria-hidden="true"
      data-testid="layout-close-up"
      className="absolute"
      style={{ left: panel.x * scale, top: panel.y * scale, width: panel.w * scale, height: panel.h * scale }}
      onClick={() => {
        const v = video.current;
        if (v?.paused) void v.play();
        else v?.pause();
      }}
    />
  );
}
