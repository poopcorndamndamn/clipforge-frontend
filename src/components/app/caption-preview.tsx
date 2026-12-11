"use client";

import type { CSSProperties } from "react";
import { CARD_FONT_FAMILY, CARD_SCALE, CARD_TRACKING_EM, CARD_WEIGHT, type CaptionLook, cardTextOn, litRuns } from "@/lib/caption-look";
import type { CaptionLine } from "@/lib/captions";
import { cn } from "@/lib/utils";

/** One caption line as it will look in the render: capitals, key-word colour, glow and the pop / fade-in. */
export function CaptionPreview({ line, time, fontPx, look, box }: { line: CaptionLine; time: number; fontPx: number; look?: CaptionLook | null; box?: string }) {
  if (look === "card") return <CardPreview line={line} time={time} fontPx={fontPx} box={box ?? "#FF3B1F"} />;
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

/** The Card look (see lib/caption-look.ts), matching the on-device renderer: one box per lit phrase. */
function CardPreview({ line, time, fontPx, box }: { line: CaptionLine; time: number; fontPx: number; box: string }) {
  const runs = litRuns(line, time);
  const runOf = new Map<number, number>();
  runs.forEach((run, r) => run.forEach((i) => runOf.set(i, r)));
  // group the words into plain stretches and lit phrases, so a lit phrase wraps as one box (box-decoration: clone)
  const groups: { lit: boolean; words: number[] }[] = [];
  line.words.forEach((_, i) => {
    const lit = runOf.has(i);
    const last = groups[groups.length - 1];
    if (last && last.lit === lit && (!lit || runOf.get(last.words[last.words.length - 1]!) === runOf.get(i))) last.words.push(i);
    else groups.push({ lit, words: [i] });
  });
  const ink = cardTextOn(box);
  const text = (i: number) => (line.words[i]!.emoji ? line.words[i]!.t : line.words[i]!.t.toUpperCase());
  return (
    <span
      key={line.start}
      className={cn("inline-block max-w-full text-center text-white", line.anim === "pop" && "cf-caption-pop", line.anim === "fade" && "cf-caption-fade")}
      style={{
        fontFamily: CARD_FONT_FAMILY,
        fontWeight: CARD_WEIGHT,
        fontSize: fontPx * CARD_SCALE * line.scale,
        letterSpacing: `${CARD_TRACKING_EM}em`,
        lineHeight: 1.08,
        textShadow: "0 0.04em 0.22em rgba(0,0,0,.55)",
      }}
    >
      {groups.map((g, k) => (
        <span key={k}>
          {k > 0 ? " " : ""}
          {g.lit ? (
            <span className="rounded-[0.12em] px-[0.14em] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" style={{ background: box, color: ink, textShadow: "none" }}>
              {g.words.map(text).join(" ")}
            </span>
          ) : (
            g.words.map(text).join(" ")
          )}
        </span>
      ))}
    </span>
  );
}
