import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { ClipSample, Plate } from "./content";

// A clip frame drawn the way short-form actually looks: a lit plate, a burned-in caption with one word highlighted,
// the source timecode and the scrub bar. Decorative everywhere it appears, so it is hidden from assistive technology.

const PLATE: Record<Plate, { bg: string; ink: string; litBg: string; litInk: string; dim: string; light: string }> = {
  red: { bg: "var(--plate-red)", ink: "#0b0b0b", litBg: "#0b0b0b", litInk: "#ff3b1f", dim: "rgb(11 11 11 / .55)", light: "rgb(255 210 190 / .55)" },
  ink: { bg: "var(--plate-ink)", ink: "#f2f1ed", litBg: "#ff3b1f", litInk: "#0b0b0b", dim: "rgb(242 241 237 / .45)", light: "rgb(255 59 31 / .32)" },
  paper: { bg: "var(--plate-paper)", ink: "#0b0b0b", litBg: "#ff3b1f", litInk: "#0b0b0b", dim: "rgb(11 11 11 / .5)", light: "rgb(255 255 255 / .9)" },
  cobalt: { bg: "var(--plate-cobalt)", ink: "#f2f1ed", litBg: "#f2f1ed", litInk: "#2448ff", dim: "rgb(242 241 237 / .55)", light: "rgb(140 170 255 / .55)" },
};

function splitLit(caption: string, lit: string): [string, string, string] {
  const i = caption.toLowerCase().indexOf(lit.toLowerCase());
  if (i < 0) return [caption, "", ""];
  return [caption.slice(0, i), caption.slice(i, i + lit.length), caption.slice(i + lit.length)];
}

// deterministic waveform heights per card so server and client render the same bars
function bars(seed: string, n = 22): number[] {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return Array.from({ length: n }, () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return 18 + ((h >>> 8) % 82);
  });
}

export function ClipCard({
  clip,
  className,
  style,
  compact = false,
}: {
  clip: ClipSample;
  className?: string;
  style?: CSSProperties;
  compact?: boolean;
}) {
  const p = PLATE[clip.plate];
  const [before, lit, after] = splitLit(clip.caption, clip.lit);
  const progress = (parseInt(clip.tc.slice(3, 5), 10) * 60 + parseInt(clip.tc.slice(6, 8), 10)) / 3600;
  return (
    <div
      aria-hidden
      inert
      className={cn("grain relative aspect-[9/16] overflow-hidden rounded-[6%/3.4%] select-none [container-type:inline-size]", className)}
      style={{ background: p.bg, color: p.ink, ...style }}
    >
      {/* key light: suggests a lit scene without pretending to be footage */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 70% at 85% 0%, ${p.light}, transparent 60%)` }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-[7%]">
        <span className="timecode flex items-center gap-[0.35em] text-[5.4cqw] font-medium" style={{ color: p.dim }}>
          <span className="inline-block size-[0.55em] rounded-full bg-[#ff3b1f]" style={clip.plate === "red" ? { background: p.ink } : undefined} />
          {clip.tc}
        </span>
        {!compact && (
          <span className="timecode text-[5.4cqw] font-medium" style={{ color: p.dim }}>
            {clip.score.toFixed(1)}
          </span>
        )}
      </div>

      <div className="absolute inset-x-[7%] bottom-[19%]">
        <p className="caption-type text-[10.5cqw]" style={{ color: p.ink }}>
          {before}
          {lit && (
            <span className="box-decoration-clone rounded-[0.12em] px-[0.12em]" style={{ background: p.litBg, color: p.litInk }}>
              {lit}
            </span>
          )}
          {after}
        </p>
      </div>

      <div className="absolute inset-x-[7%] bottom-[6%] space-y-[6%]">
        {!compact && (
          <div className="flex h-[9cqw] items-end gap-[2px]">
            {bars(clip.caption).map((b, i) => (
              <span key={i} className="flex-1 rounded-[1px]" style={{ height: `${b}%`, background: p.dim, opacity: 0.7 }} />
            ))}
          </div>
        )}
        <div className="relative h-[2px] overflow-hidden rounded-full" style={{ background: p.dim }}>
          <span className="absolute inset-y-0 left-0" style={{ width: `${Math.max(8, progress * 100)}%`, background: clip.plate === "red" ? p.ink : "#ff3b1f" }} />
        </div>
      </div>
    </div>
  );
}
