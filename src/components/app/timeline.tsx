"use client";

import { useCallback, useEffect, useRef } from "react";
import { cn, clamp, formatDuration } from "@/lib/utils";

type Props = {
  duration: number;
  start: number;
  end: number;
  playhead: number;
  scenes: { start: number; end: number }[];
  disabled?: boolean;
  onChange: (start: number, end: number) => void;
  onSeek: (t: number) => void;
};

const MIN_LEN = 1;

/** Source-length timeline with draggable in/out handles, scene markers and a scrubbable playhead. */
export function Timeline({ duration, start, end, playhead, scenes, disabled, onChange, onSeek }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<null | "in" | "out" | "range" | "scrub">(null);
  const grab = useRef(0);

  const timeAt = useCallback(
    (clientX: number) => {
      const r = track.current!.getBoundingClientRect();
      return clamp(((clientX - r.left) / r.width) * duration, 0, duration);
    },
    [duration],
  );

  const onMove = useCallback(
    (e: PointerEvent) => {
      const t = timeAt(e.clientX);
      if (drag.current === "in") onChange(clamp(t, 0, end - MIN_LEN), end);
      else if (drag.current === "out") onChange(start, clamp(t, start + MIN_LEN, duration));
      else if (drag.current === "range") {
        const len = end - start;
        const s = clamp(t - grab.current, 0, duration - len);
        onChange(s, s + len);
      } else if (drag.current === "scrub") onSeek(t);
    },
    [timeAt, onChange, start, end, duration, onSeek],
  );

  // Removes the window listeners of a drag in progress. Runs when the drag ends, is cancelled by the browser, or the timeline unmounts.
  const endDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => endDrag.current?.(), []);

  const begin = (mode: "in" | "out" | "range" | "scrub", e: React.PointerEvent) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    endDrag.current?.();
    drag.current = mode;
    if (mode === "range") grab.current = timeAt(e.clientX) - start;
    const move = (ev: PointerEvent) => onMove(ev);
    const stop = () => {
      drag.current = null;
      endDrag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    endDrag.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    if (mode === "scrub") onSeek(timeAt(e.clientX));
  };

  const pct = (t: number) => `${(t / duration) * 100}%`;
  const nudge = (handle: "in" | "out", e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 1 : 0.1;
    const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (disabled) return;
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const toStart = e.key === "Home";
      if (handle === "in") onChange(toStart ? 0 : end - MIN_LEN, end);
      else onChange(start, toStart ? start + MIN_LEN : duration);
      return;
    }
    if (!dir) return;
    e.preventDefault();
    if (handle === "in") onChange(clamp(start + dir * step, 0, end - MIN_LEN), end);
    else onChange(start, clamp(end + dir * step, start + MIN_LEN, duration));
  };

  const ticks = Math.min(10, Math.max(2, Math.floor(duration / 10)));

  return (
    <div className="select-none">
      <div className="relative mb-1.5 h-4 text-[10px] text-subtle" aria-hidden>
        {Array.from({ length: ticks + 1 }).map((_, i) => (
          <span key={i} className={cn("timecode absolute", i === 0 ? "" : i === ticks ? "-translate-x-full" : "-translate-x-1/2")} style={{ left: `${(i / ticks) * 100}%` }}>
            {formatDuration((duration * i) / ticks)}
          </span>
        ))}
      </div>
      <div
        ref={track}
        onPointerDown={(e) => begin("scrub", e)}
        className={cn("ticks relative h-[72px] touch-none overflow-hidden rounded-xl border border-border bg-surface-2 [background-position:0_100%] [background-repeat:repeat-x] [background-size:12px_8px]", !disabled && "cursor-pointer")}
        role="group"
        aria-label="Clip timeline"
      >
        {scenes.map((s, i) => (
          <div key={i} className={cn("absolute inset-y-0 border-l border-border-strong/60", i % 2 ? "bg-white/[0.015]" : "bg-white/[0.035]")} style={{ left: pct(s.start), width: pct(s.end - s.start) }} />
        ))}
        {/* dimmed outside region */}
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-black/55" style={{ width: pct(start) }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 bg-black/55" style={{ width: `${100 - (end / duration) * 100}%` }} />
        {/* selected range */}
        <div
          onPointerDown={(e) => begin("range", e)}
          className={cn("absolute inset-y-0 border-y-2 border-accent bg-accent/15", !disabled && "cursor-grab active:cursor-grabbing")}
          style={{ left: pct(start), width: pct(end - start) }}
        >
          <span className="timecode pointer-events-none absolute left-1/2 top-1.5 -translate-x-1/2 rounded-full bg-background/85 px-2 text-[10.5px] font-medium">{(end - start).toFixed(1)}s</span>
        </div>
        {/* handles */}
        {(["in", "out"] as const).map((h) => (
          <div
            key={h}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={h === "in" ? "Trim start" : "Trim end"}
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={h === "in" ? start : end}
            aria-valuetext={formatDuration(h === "in" ? start : end, true)}
            onPointerDown={(e) => begin(h, e)}
            onKeyDown={(e) => nudge(h, e)}
            className={cn("absolute inset-y-0 z-10 flex w-5 -translate-x-1/2 items-center justify-center bg-accent outline-offset-2", h === "in" ? "rounded-l-md" : "rounded-r-md", !disabled && "cursor-ew-resize")}
            style={{ left: pct(h === "in" ? start : end) }}
          >
            <span className="h-5 w-0.5 rounded bg-on-accent/60" />
          </div>
        ))}
        {/* playhead */}
        <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-foreground" style={{ left: pct(clamp(playhead, 0, duration)) }}>
          <span className="absolute -top-0 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-foreground" />
        </div>
      </div>
    </div>
  );
}
