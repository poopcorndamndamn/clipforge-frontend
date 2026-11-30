"use client";

import type { CSSProperties } from "react";
import type { CaptionLine } from "@/lib/captions";
import { cn } from "@/lib/utils";

/** One caption line as it will look in the render: capitals, key-word colour, glow and the pop / fade-in. */
export function CaptionPreview({ line, time, fontPx }: { line: CaptionLine; time: number; fontPx: number }) {
  const activeIndex = line.mode === "active" ? line.words.findIndex((w) => !w.emoji && time >= w.s && time < w.e) : -1;
  return (
    <span
      key={line.start} // a new line restarts the entrance animation
      className={cn(
        "inline-block max-w-full text-center font-black leading-tight text-white",
        line.anim === "pop" && "cf-caption-pop",
        line.anim === "fade" && "cf-caption-fade",
      )}
      style={{ fontSize: fontPx * line.scale, WebkitTextStroke: `${Math.max(1, fontPx * 0.05)}px #000`, paintOrder: "stroke fill", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}
    >
      {line.words.map((w, i) => {
        const color = w.c ?? (i === activeIndex ? line.hl : undefined);
        const style: CSSProperties = color ? { color, ...(line.glow && w.c ? { textShadow: `0 0 ${fontPx * 0.4}px ${color}, 0 0 ${fontPx * 0.15}px ${color}` } : {}) } : {};
        return (
          <span key={i} style={style}>
            {w.t}
            {i < line.words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
}
