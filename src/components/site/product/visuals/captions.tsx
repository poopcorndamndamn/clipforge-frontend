"use client";

import { Download, Merge, Scissors } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { prefersReducedMotion } from "../../landing/motion";
import { Window } from "../kit";

// The five caption styles the app renders (lib/captions.ts), drawn the way each one behaves.

const WORDS = ["The", "first", "three", "seconds", "decide", "everything"];
const KEY = new Set([2, 3, 5]); // words a key-word style would colour
const YELLOW = "#FFD60A";
const GREEN = "#39E639";
const ORANGE = "#FF5B2E";

type StyleId = "viral" | "neon" | "pop" | "bold" | "classic";
export const STYLES: { id: StyleId; label: string; hint: string; chunk: number }[] = [
  { id: "viral", label: "Viral", hint: "2–3 words, ALL CAPS, one key word in colour", chunk: 3 },
  { id: "neon", label: "Neon", hint: "Like Viral, with a glowing key word", chunk: 3 },
  { id: "pop", label: "Pop", hint: "Each word turns yellow as it is spoken", chunk: 3 },
  { id: "bold", label: "Bold", hint: "BIG CAPITALS, orange word highlight", chunk: 2 },
  { id: "classic", label: "Classic", hint: "Plain white text", chunk: 6 },
];

/** One caption line in a given style, with `spoken` = index of the word being said. */
export function CaptionLine({ style, spoken, size = "lg" }: { style: StyleId; spoken: number; size?: "lg" | "sm" }) {
  const s = STYLES.find((x) => x.id === style)!;
  const start = Math.floor(spoken / s.chunk) * s.chunk;
  const line = WORDS.slice(start, start + s.chunk).map((w, k) => ({ w, i: start + k }));
  const caps = style !== "classic";
  return (
    <p
      className={cn(
        "text-center leading-[1.05] text-white [text-shadow:0_2px_0_rgb(0_0_0/0.85),0_0_12px_rgb(0_0_0/0.6)]",
        caps ? "caption-type" : "font-semibold tracking-[-0.01em]",
        size === "lg" ? (style === "bold" ? "text-[13cqw]" : style === "classic" ? "text-[7.5cqw]" : "text-[10.5cqw]") : style === "bold" ? "text-[12cqw]" : style === "classic" ? "text-[7cqw]" : "text-[9.5cqw]",
      )}
    >
      {line.map(({ w, i }) => {
        let color: string | undefined;
        let glow: string | undefined;
        if ((style === "viral" || style === "neon") && KEY.has(i)) color = style === "neon" ? GREEN : YELLOW;
        if (style === "neon" && KEY.has(i)) glow = `0 0 10px ${GREEN}, 0 0 24px ${GREEN}`;
        if (style === "pop" && i <= spoken) color = YELLOW;
        if (style === "bold" && i === spoken) color = ORANGE;
        return (
          <span key={i} className={cn("inline-block px-[0.08em]", style === "bold" && i === spoken && "scale-110")} style={{ color, textShadow: glow }}>
            {caps ? w.toUpperCase() : w}
          </span>
        );
      })}
    </p>
  );
}

function Plate({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grain relative aspect-[9/16] overflow-hidden rounded-[14px] bg-[var(--plate-ink)] [container-type:inline-size]", className)}>
      <div className="absolute inset-0 bg-[radial-gradient(90%_60%_at_70%_15%,rgb(255_59_31/0.45),transparent_62%),radial-gradient(80%_50%_at_10%_100%,rgb(36_72_255/0.4),transparent_60%)]" />
      <div className="absolute inset-x-[6%] bottom-[22%]">{children}</div>
    </div>
  );
}

/** Hero: one line of speech, played through every style in turn. */
export function CaptionStylerVisual() {
  const [tick, setTick] = useState(2);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && setTick((t) => t + 1), 420);
    return () => window.clearInterval(id);
  }, []);
  const per = WORDS.length + 3; // the sentence, then a short hold
  const style = STYLES[Math.floor(tick / per) % STYLES.length];
  const spoken = Math.min(WORDS.length - 1, tick % per);
  return (
    <Window label="Caption styles">
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] gap-5">
        <Plate>
          <CaptionLine style={style.id} spoken={spoken} />
        </Plate>
        <ul className="flex flex-col gap-1.5">
          {STYLES.map((s) => (
            <li key={s.id} className={cn("rounded-xl border px-3 py-2.5 transition-colors duration-300", s.id === style.id ? "border-foreground bg-surface-3" : "border-border")}>
              <div className="flex items-center justify-between text-[13px] font-medium">
                {s.label}
                {s.id === style.id && <span className="rec-dot" />}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-subtle">{s.hint}</div>
            </li>
          ))}
        </ul>
      </div>
    </Window>
  );
}

const SWATCHES = ["#FFD60A", "#39E639", "#FF5B2E", "#FF3B30", "#FF4FD8", "#22D3EE", "#3B82F6", "#A855F7", "#FFFFFF"];

/** The knobs: highlight colour, words per line, entrance. */
export function CaptionOptionsVisual() {
  return (
    <Window label="Caption options">
      <div className="text-[12px] text-subtle">Highlight colour</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {SWATCHES.map((c, i) => (
          <span key={c} className={cn("size-8 rounded-full border-2", i === 0 ? "border-foreground" : "border-transparent")} style={{ background: c }} />
        ))}
      </div>
      <div className="mt-5 text-[12px] text-subtle">Words per line</div>
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={cn("timecode rounded-md border py-1.5 text-center text-[13px]", n === 3 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
            {n}
          </span>
        ))}
      </div>
      <div className="mt-5 text-[12px] text-subtle">Caption animation</div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {["Pop in", "Fade in", "None"].map((a, i) => (
          <span key={a} className={cn("rounded-md border py-1.5 text-center text-[12.5px]", i === 0 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
            {a}
          </span>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-[13px]">
        Emojis
        <span className="inline-flex h-5 w-9 items-center rounded-full bg-accent px-0.5">
          <span className="ml-auto size-4 rounded-full bg-on-accent" />
        </span>
      </div>
    </Window>
  );
}

const CUES = [
  ["12:44.2", "12:45.9", "THE FIRST THREE"],
  ["12:45.9", "12:47.1", "SECONDS DECIDE"],
  ["12:47.1", "12:48.4", "EVERYTHING"],
  ["12:48.4", "12:50.6", "SO LEAD WITH IT"],
];

/** Line-by-line editing: text, timing, split, merge, and the SRT. */
export function CaptionEditVisual() {
  return (
    <Window label="Subtitles · Edited">
      <ol className="space-y-1.5">
        {CUES.map(([a, b, t], i) => (
          <li key={a} className={cn("grid grid-cols-[5.2rem_1fr_auto] items-center gap-3 rounded-lg border px-3 py-2", i === 1 ? "border-foreground bg-surface-3" : "border-border")}>
            <span className="timecode text-[10.5px] leading-tight text-subtle">
              {a}
              <br />
              {b}
            </span>
            <span className={cn("text-[13px] font-semibold", i === 1 && "underline decoration-accent decoration-2 underline-offset-4")}>{t}</span>
            {i === 1 ? (
              <span className="flex gap-1 text-muted">
                <Scissors className="size-3.5" />
                <Merge className="size-3.5" />
              </span>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-[11.5px] text-subtle">Edits stay on this clip; the source transcript is untouched</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border-strong px-2.5 py-1 text-[11.5px]">
          <Download className="size-3" /> SRT
        </span>
      </div>
    </Window>
  );
}
