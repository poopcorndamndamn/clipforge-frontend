"use client";

import { Captions, Check, Crop, Download, ShieldCheck, Sparkles, X, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/utils";
import { prefersReducedMotion } from "./motion";

/*
 * The landing page's product stage. One example recording runs through the five things CLIPFORGE does
 * to it: rank moments, caption them, reframe them, check the rights, export. Every control maps to a real
 * product capability (aspect ratios, crop / blur-fit, focus point, subtitle position and size, the server's
 * rights checks, FFmpeg exports and the three delivery routes). The footage is a rendered light plate, not
 * a stock video, and the recording is labelled as an example.
 */

const RECORDING_SECONDS = 58 * 60 + 12;
const WORD_MS = 300;
const HOLD_MS = 1300;
const AUTO_MS = 7000;

const MOMENTS = [
  { start: 0.07, score: 91, label: "Strong hook", reason: "Opens on a direct question", seconds: 34, title: "Nobody checks the licence", line: "So why does nobody check the licence before the edit?" },
  { start: 0.3, score: 87, label: "Clear takeaway", reason: "States one idea the viewer can act on", seconds: 41, title: "Rights first, then cut", line: "Clear the rights first, then cut as many clips as you like." },
  { start: 0.53, score: 82, label: "Topic shift", reason: "A new topic begins at this sentence", seconds: 28, title: "Going vertical-first", line: "Here is what changed when we went vertical-first." },
  { start: 0.76, score: 79, label: "Quotable", reason: "Short, self-contained line", seconds: 22, title: "A paper trail per clip", line: "Every clip should carry its own paper trail." },
] as const;

const MODES: { id: Mode; label: string; icon: LucideIcon; blurb: string }[] = [
  { id: "moments", label: "AI moments", icon: Sparkles, blurb: "Candidate clips ranked across the whole hour, each with a plain-English reason." },
  { id: "captions", label: "Captions", icon: Captions, blurb: "Word-timed subtitles you edit line by line, burned in where you want them." },
  { id: "reframe", label: "Reframe", icon: Crop, blurb: "Vertical, 4:5, square or landscape. Set the focus point; crop or blur-fit." },
  { id: "rights", label: "Rights check", icon: ShieldCheck, blurb: "The licence is checked by the server before render, approval, download and delivery." },
  { id: "export", label: "Export", icon: Download, blurb: "FFmpeg renders real MP4s. Deliver as a download, a ZIP package or a signed webhook." },
];

type Mode = "moments" | "captions" | "reframe" | "rights" | "export";
type Aspect = "9:16" | "4:5" | "1:1" | "16:9";
type CapPos = "top" | "middle" | "bottom";

const ASPECTS: { id: Aspect; ratio: number; px: string }[] = [
  { id: "9:16", ratio: 9 / 16, px: "1080×1920" },
  { id: "4:5", ratio: 4 / 5, px: "1080×1350" },
  { id: "1:1", ratio: 1, px: "1080×1080" },
  { id: "16:9", ratio: 16 / 9, px: "1920×1080" },
];

// Deterministic waveform so server and client render identical markup.
const BARS = Array.from({ length: 96 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 0.41) * Math.cos(i * 0.137));
  const b = Math.abs(Math.sin(i * 1.7 + 1.3)) * 0.35;
  return Math.round(Math.min(1, 0.2 + a * 0.68 + b * 0.3) * 1000) / 10;
});

function clock(totalSeconds: number, frames = true) {
  const t = Math.max(0, totalSeconds);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const parts = [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
  return frames ? `${parts}:${String(Math.floor((t % 1) * 25)).padStart(2, "0")}` : parts;
}
const words = (line: string) => line.split(" ");

export function Stage() {
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const [mode, setMode] = useState<Mode>("moments");
  const [moment, setMoment] = useState(0);
  const [word, setWord] = useState(-1);
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [fit, setFit] = useState<"crop" | "blur_fit">("crop");
  const [focus, setFocus] = useState(0.38);
  const [capPos, setCapPos] = useState<CapPos>("bottom");
  const [capSize, setCapSize] = useState<"S" | "M" | "L">("M");
  const [revoked, setRevoked] = useState(false);
  const [inView, setInView] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [userPicked, setUserPicked] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    // Read once on mount; the stage then renders its static, fully readable state under reduced motion.
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Karaoke: words light up one by one; after the line, hold, then move on (only the moments tab browses).
  const playing = inView && !reduced;
  useEffect(() => {
    if (!playing) return;
    const count = words(MOMENTS[moment]!.line).length;
    const done = word >= count - 1;
    const t = window.setTimeout(
      () => {
        if (!done) return setWord((w) => w + 1);
        setWord(-1);
        if (mode === "moments") setMoment((m) => (m + 1) % MOMENTS.length);
      },
      done ? HOLD_MS : word < 0 ? 380 : WORD_MS,
    );
    return () => window.clearTimeout(t);
  }, [playing, word, moment, mode]);

  const autoAdvance = playing && !hovering && !userPicked;
  const next = useCallback(() => setMode((m) => MODES[(MODES.findIndex((x) => x.id === m) + 1) % MODES.length]!.id), []);

  const pick = (m: Mode) => {
    setUserPicked(true);
    setMode(m);
  };

  const current = MOMENTS[moment]!;
  const shownWord = reduced ? words(current.line).length - 1 : word;
  const tc = current.start * RECORDING_SECONDS + Math.max(0, shownWord) * (WORD_MS / 1000);
  const aspectInfo = ASPECTS.find((a) => a.id === aspect)!;

  return (
    <div
      ref={root}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovering(true);
      }}
      onPointerLeave={() => setHovering(false)}
      onFocusCapture={() => setHovering(true)}
      onBlurCapture={() => setHovering(false)}
      className="relative"
    >
      {/* the frame */}
      <div className="relative overflow-hidden rounded-[28px] border border-border-strong bg-surface shadow-[0_40px_120px_-50px_rgb(46_91_255/0.55),0_1px_0_0_rgb(255_255_255/0.05)_inset]">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-subtle">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="live-dot text-danger" aria-hidden />
            <span className="truncate">
              Example recording · <span className="text-foreground/80">Ep. 42, The licence nobody read</span>
            </span>
          </span>
          <span className="hidden shrink-0 sm:inline">58:12 · 1920×1080 · Licence LIC-0142</span>
        </div>

        <div className="grid gap-5 p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            <Monitor
              mode={mode}
              moment={current}
              word={shownWord}
              tc={tc}
              aspect={aspectInfo}
              fit={fit}
              focus={focus}
              setFocus={setFocus}
              capPos={capPos}
              capSize={capSize}
              revoked={revoked}
            />
            <div
              role="tabpanel"
              id={`${id}-panel`}
              aria-labelledby={`${id}-tab-${mode}`}
              className="min-h-[148px] rounded-2xl border border-border bg-background/60 p-4"
            >
              <p className="sr-only">{MODES.find((m) => m.id === mode)!.blurb}</p>
              {mode === "moments" && <MomentsPanel moment={moment} word={shownWord} onPick={(i) => { setMoment(i); setWord(-1); }} />}
              {mode === "captions" && <CaptionsPanel moment={current} word={shownWord} capPos={capPos} setCapPos={setCapPos} capSize={capSize} setCapSize={setCapSize} />}
              {mode === "reframe" && <ReframePanel aspect={aspect} setAspect={setAspect} fit={fit} setFit={setFit} focus={focus} setFocus={setFocus} />}
              {mode === "rights" && <RightsPanel revoked={revoked} setRevoked={setRevoked} seconds={current.seconds} />}
              {mode === "export" && <ExportPanel moment={moment} playing={playing} revoked={revoked} aspect={aspectInfo} />}
            </div>
          </div>

          <div className="flex flex-col items-center gap-3">
            <div className="flex h-[400px] w-full items-center justify-center sm:h-[533px]">
              <ClipCard moment={current} index={moment} word={shownWord} aspect={aspectInfo} fit={fit} focus={focus} capPos={capPos} capSize={capSize} revoked={revoked} />
            </div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle">
              Output · {aspect} · {aspectInfo.px} · {fit === "crop" ? "crop" : "blur-fit"}
            </p>
          </div>
        </div>
      </div>

      {/* the tab rail */}
      <div role="tablist" aria-label="What CLIPFORGE does to the recording" className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {MODES.map((m) => {
          const on = m.id === mode;
          return (
            <button
              key={m.id}
              role="tab"
              id={`${id}-tab-${m.id}`}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(m.id)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const i = MODES.findIndex((x) => x.id === mode);
                const n = MODES[(i + (e.key === "ArrowRight" ? 1 : MODES.length - 1)) % MODES.length]!;
                pick(n.id);
                document.getElementById(`${id}-tab-${n.id}`)?.focus();
              }}
              className={cn(
                "pressable relative flex h-10 items-center gap-2 overflow-hidden rounded-full border px-4 text-[13px] font-medium transition-[background-color,border-color,color] duration-200",
                on ? "border-foreground bg-foreground text-background" : "border-border-strong bg-surface/70 text-muted hover:border-foreground/30 hover:text-foreground",
              )}
            >
              <m.icon className="size-4" aria-hidden />
              {m.label}
              {on && autoAdvance && (
                <span
                  key={`${m.id}-progress`}
                  aria-hidden
                  onAnimationEnd={next}
                  className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-electric"
                  style={{ animation: `rail-progress ${AUTO_MS}ms linear both` }}
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mx-auto mt-4 max-w-xl text-center text-[14px] text-muted" aria-live="polite">
        {MODES.find((m) => m.id === mode)!.blurb}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ program monitor */
function Monitor({
  mode,
  moment,
  word,
  tc,
  aspect,
  fit,
  focus,
  setFocus,
  capPos,
  capSize,
  revoked,
}: {
  mode: Mode;
  moment: (typeof MOMENTS)[number];
  word: number;
  tc: number;
  aspect: (typeof ASPECTS)[number];
  fit: "crop" | "blur_fit";
  focus: number;
  setFocus: (v: number) => void;
  capPos: CapPos;
  capSize: "S" | "M" | "L";
  revoked: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const reframing = mode === "reframe";
  // Crop window size as a fraction of the 16:9 frame width (full height unless the output is wider).
  const cropW = Math.min(1, (aspect.ratio / (16 / 9)));
  const left = Math.min(1 - cropW, Math.max(0, focus - cropW / 2));

  const setFromPointer = (e: ReactPointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setFocus(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100) / 100);
  };

  return (
    <div
      ref={box}
      onPointerDown={(e) => {
        if (!reframing || fit !== "crop") return;
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setFromPointer(e);
      }}
      onPointerMove={(e) => dragging.current && setFromPointer(e)}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      className={cn(
        "relative aspect-video w-full touch-pan-y overflow-hidden rounded-2xl border border-border bg-[#07070a]",
        reframing && fit === "crop" && "cursor-ew-resize",
      )}
      aria-hidden
    >
      <StudioLight />

      {/* HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-3 font-mono text-[10px] uppercase tracking-[0.16em] text-foreground/70 sm:p-4 sm:text-[11px]">
        <span className="flex items-center gap-2">
          <span className="rounded border border-foreground/25 px-1.5 py-0.5">PGM</span>
          <span className="hidden sm:inline">Source · 16:9</span>
        </span>
        <span className="tabular">{clock(tc)}</span>
      </div>
      {/* title-safe frame */}
      <div className="pointer-events-none absolute inset-[7%] rounded-sm border border-dashed border-foreground/10" />

      {/* burned-in caption, at the chosen position */}
      {!reframing && (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-[10%] flex justify-center text-center transition-[top,bottom] duration-300",
            capPos === "top" && "top-[14%]",
            capPos === "middle" && "top-1/2 -translate-y-1/2",
            capPos === "bottom" && "bottom-[13%]",
          )}
        >
          <p
            className={cn(
              "font-semibold leading-tight text-foreground [text-shadow:0_2px_18px_rgb(0_0_0/0.8)]",
              capSize === "S" && "text-[clamp(12px,1.5vw,20px)]",
              capSize === "M" && "text-[clamp(14px,2vw,27px)]",
              capSize === "L" && "text-[clamp(16px,2.5vw,34px)]",
            )}
          >
            {words(moment.line).map((w, i) => (
              <span key={`${moment.start}-${i}`}>
                {i > 0 && " "}
                <span className="cap-word" data-on={i === word}>
                  {w}
                </span>
              </span>
            ))}
          </p>
        </div>
      )}

      {/* reframe: the crop window, outside dimmed */}
      {reframing && fit === "crop" && (
        <motion.div
          className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-accent shadow-[0_0_0_9999px_rgb(5_6_8/0.62)]"
          initial={false}
          animate={{ left: `${left * 100}%`, width: `${cropW * 100}%` }}
          transition={{ type: "spring", duration: 0.35, bounce: 0 }}
        >
          <span className="absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-background" />
          <span className="absolute left-2 top-2 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-on-accent">{aspect.id}</span>
        </motion.div>
      )}
      {reframing && fit === "blur_fit" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="rounded-full border border-accent/60 bg-background/80 px-3 py-1 font-mono text-[11px] text-accent">Whole frame kept · blurred fill top and bottom</span>
        </div>
      )}

      {mode === "rights" && revoked && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[repeating-linear-gradient(135deg,rgb(255_95_86/0.08)_0_12px,transparent_12px_24px)]">
          <span className="font-serif-i text-[clamp(40px,7.5vw,96px)] text-danger">Suspended</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the 9:16 (or chosen) output */
function ClipCard({
  moment,
  index,
  word,
  aspect,
  fit,
  focus,
  capPos,
  capSize,
  revoked,
}: {
  moment: (typeof MOMENTS)[number];
  index: number;
  word: number;
  aspect: (typeof ASPECTS)[number];
  fit: "crop" | "blur_fit";
  focus: number;
  capPos: CapPos;
  capSize: "S" | "M" | "L";
  revoked: boolean;
}) {
  // Card keeps its width (225px phones, 300px desktop); wider outputs get shorter, never wider.
  // The 16:9 plate is as tall as the card, so the card shows a window of it. Pan so the focus point sits in
  // the middle of that window, clamped so the window never leaves the plate.
  const visible = Math.min(1, aspect.ratio / (16 / 9));
  const maxPan = (1 - visible) / 2;
  const pan = Math.max(-maxPan, Math.min(maxPan, 0.5 - focus)) * 100;

  return (
    <motion.div
      layout
      transition={{ type: "spring", duration: 0.45, bounce: 0 }}
      className="relative w-[225px] overflow-hidden rounded-[22px] border border-border-strong bg-[#07070a] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)] sm:w-[300px]"
      style={{ aspectRatio: aspect.ratio, borderRadius: 22 }}
      aria-hidden
    >
      <motion.div layout className="absolute inset-0">
        {/* the same studio plate, cropped: it pans with the focus point */}
        <div className={cn("absolute inset-y-0 left-1/2 aspect-video transition-transform duration-500 ease-[var(--ease-out)]", fit === "blur_fit" && "opacity-70 blur-2xl")} style={{ transform: `translateX(calc(-50% + ${fit === "crop" ? pan : 0}%))` }}>
          <StudioLight />
        </div>
        {fit === "blur_fit" && (
          <>
            <div className="absolute inset-0 bg-background/40" />
            <div className="absolute inset-x-0 top-1/2 aspect-video -translate-y-1/2 overflow-hidden border-y border-foreground/15">
              <StudioLight />
            </div>
          </>
        )}

        {/* title overlay */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="truncate rounded-md bg-background/85 px-2 py-1 text-[11px] font-semibold text-foreground">{moment.title}</span>
          <span className="shrink-0 font-mono text-[10px] text-foreground/70">M{index + 1}</span>
        </div>

        {/* caption */}
        <div
          className={cn(
            "absolute inset-x-4 flex justify-center text-center",
            capPos === "top" && "top-[16%]",
            capPos === "middle" && "top-1/2 -translate-y-1/2",
            capPos === "bottom" && "bottom-[18%]",
          )}
        >
          <p
            className={cn(
              "font-sans font-extrabold uppercase leading-[1] tracking-[-0.02em] text-foreground [text-shadow:0_2px_14px_rgb(0_0_0/0.8)]",
              capSize === "S" && "text-[17px] sm:text-[21px]",
              capSize === "M" && "text-[21px] sm:text-[27px]",
              capSize === "L" && "text-[25px] sm:text-[33px]",
            )}
          >
            {words(moment.line).map((w, i) => (
              <span key={`${moment.start}-${i}`}>
                {i > 0 && " "}
                <span className="cap-word" data-on={i === word}>
                  {w}
                </span>
              </span>
            ))}
          </p>
        </div>

        {/* footer */}
        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
          <span className="text-foreground/70">{moment.seconds} s</span>
          {revoked ? (
            <span className="flex items-center gap-1 rounded-full bg-danger/90 px-2 py-0.5 font-semibold text-background">
              <X className="size-3" /> Suspended
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 font-semibold text-on-accent">
              <Check className="size-3" /> Cleared
            </span>
          )}
        </div>
        {revoked && <div className="absolute inset-0 bg-background/55" />}
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ panels */
function MomentsPanel({ moment, word, onPick }: { moment: number; word: number; onPick: (i: number) => void }) {
  const m = MOMENTS[moment]!;
  const lineLen = words(m.line).length;
  const head = m.start + 0.06 * (Math.max(0, word) / lineLen);
  return (
    <div className="space-y-3">
      <div className="relative h-16 overflow-hidden rounded-xl border border-border bg-surface-2">
        <div className="absolute inset-x-2 inset-y-2 flex items-center gap-[2px]" aria-hidden>
          {BARS.map((h, i) => (
            <span key={i} className="flex-1 rounded-full bg-foreground/15" style={{ height: `${h}%` }} />
          ))}
        </div>
        {MOMENTS.map((x, i) => (
          <button
            key={x.start}
            type="button"
            onClick={() => onPick(i)}
            aria-pressed={i === moment}
            aria-label={`Moment ${i + 1}: ${x.label}, score ${x.score}`}
            className={cn(
              "absolute inset-y-1.5 rounded-lg border-2 font-mono text-[10px] font-semibold transition-[background-color,border-color,color] duration-200",
              i === moment ? "border-accent bg-accent/25 text-accent" : "border-accent/35 bg-accent/[0.06] text-accent/70 hover:border-accent/70",
            )}
            style={{ left: `${(x.start * 100).toFixed(2)}%`, width: "9%" }}
          >
            M{i + 1}
          </button>
        ))}
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground transition-[left] duration-300 ease-linear" style={{ left: `${(head * 100).toFixed(2)}%` }} aria-hidden />
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-[14px]">
          <span className="font-serif-i text-[18px] text-accent">{m.label}.</span> <span className="text-muted">{m.reason}.</span>
        </p>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">
          {clock(m.start * RECORDING_SECONDS, false)} · {m.seconds} s · score {m.score}
        </p>
      </div>
    </div>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle">{label}</span>
      <div className="flex rounded-full border border-border bg-surface-2 p-0.5" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={o === value}
            onClick={() => onChange(o)}
            className={cn(
              "h-7 rounded-full px-3 text-[12px] font-medium capitalize transition-[background-color,color] duration-150",
              o === value ? "bg-foreground text-background" : "text-muted hover:text-foreground",
            )}
          >
            {o.replace("_", "-")}
          </button>
        ))}
      </div>
    </div>
  );
}

function CaptionsPanel({
  moment,
  word,
  capPos,
  setCapPos,
  capSize,
  setCapSize,
}: {
  moment: (typeof MOMENTS)[number];
  word: number;
  capPos: CapPos;
  setCapPos: (v: CapPos) => void;
  capSize: "S" | "M" | "L";
  setCapSize: (v: "S" | "M" | "L") => void;
}) {
  const all = words(moment.line);
  const half = Math.ceil(all.length / 2);
  const cues = [all.slice(0, half), all.slice(half)];
  const base = moment.start * RECORDING_SECONDS;
  return (
    <div className="space-y-3">
      <ol className="space-y-1.5">
        {cues.map((cue, ci) => {
          const from = base + (ci === 0 ? 0 : half) * (WORD_MS / 1000);
          const to = base + (ci === 0 ? half : all.length) * (WORD_MS / 1000);
          const live = ci === 0 ? word >= 0 && word < half : word >= half;
          return (
            <li key={ci} className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border px-3 py-2 transition-[border-color,background-color] duration-200", live ? "border-accent/50 bg-accent/[0.06]" : "border-border")}>
              <span className="font-mono text-[10.5px] text-subtle tabular">
                {clock(from)} → {clock(to)}
              </span>
              <span className="truncate text-[13.5px]">{cue.join(" ")}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-2 text-[12.5px] text-muted">
          <span className="relative inline-flex h-4 w-7 items-center rounded-full bg-accent" aria-hidden>
            <span className="absolute right-0.5 size-3 rounded-full bg-background" />
          </span>
          Burn in subtitles
        </span>
        <Seg label="Position" value={capPos} options={["top", "middle", "bottom"] as const} onChange={setCapPos} />
        <Seg label="Size" value={capSize} options={["S", "M", "L"] as const} onChange={setCapSize} />
      </div>
    </div>
  );
}

function ReframePanel({
  aspect,
  setAspect,
  fit,
  setFit,
  focus,
  setFocus,
}: {
  aspect: Aspect;
  setAspect: (a: Aspect) => void;
  fit: "crop" | "blur_fit";
  setFit: (f: "crop" | "blur_fit") => void;
  focus: number;
  setFocus: (v: number) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Seg label="Aspect" value={aspect} options={["9:16", "4:5", "1:1", "16:9"] as const} onChange={setAspect} />
        <Seg label="Mode" value={fit} options={["crop", "blur_fit"] as const} onChange={setFit} />
      </div>
      <p className="text-[13.5px] text-muted">
        {fit === "crop" ? (
          <>
            <span className="font-serif-i text-[17px] text-accent">Drag the frame</span> on the monitor to move the focus point. The output pans with it.
          </>
        ) : (
          <>
            <span className="font-serif-i text-[17px] text-accent">Blur-fit</span> keeps the whole frame and fills the rest with a soft blur.
          </>
        )}
      </p>
      <label className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.12em] text-subtle tabular">
        <span className="shrink-0">Focus x</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={focus}
          disabled={fit !== "crop"}
          onChange={(e) => setFocus(Number(e.target.value))}
          className="h-1 w-full max-w-[220px] cursor-pointer accent-[var(--accent)] disabled:opacity-40"
        />
        <span className="shrink-0">{focus.toFixed(2)} · y 0.50 · zoom 1.00</span>
      </label>
    </div>
  );
}

const CHECKS = (seconds: number): [string, string][] => [
  ["Licence active", "LIC-0142 · not expired, not revoked"],
  ["Territory", "Worldwide"],
  ["Permitted use", "Social short-form"],
  ["Derivative rights", "Granted"],
  ["Clip length", `${seconds} s, under the 90 s cap`],
  ["Expiry", "31 Mar 2027"],
];

function RightsPanel({ revoked, setRevoked, seconds }: { revoked: boolean; setRevoked: (v: boolean) => void; seconds: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {CHECKS(seconds).map(([k, v], i) => {
          const fail = revoked && (i === 0 || i === 5 || i === 2);
          return (
            <li key={k} className="flex items-center gap-2.5 text-[13px]" style={{ animation: `cf-enter 320ms var(--ease-out) ${i * 60}ms both` }}>
              <span className={cn("grid size-4 shrink-0 place-items-center rounded-full", fail ? "bg-danger/20 text-danger" : revoked ? "bg-foreground/10 text-subtle" : "bg-success/15 text-success")}>
                {fail ? <X className="size-3" aria-hidden /> : <Check className="size-3" aria-hidden />}
              </span>
              <span className="font-medium">{k}</span>
              <span className={cn("truncate", fail ? "text-danger" : "text-subtle")}>{fail && i === 0 ? "Revoked" : v}</span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-pressed={revoked}
        onClick={() => setRevoked(!revoked)}
        className={cn(
          "pressable h-9 rounded-full border px-4 text-[13px] font-medium transition-[background-color,border-color,color] duration-200",
          revoked ? "border-success/40 bg-success/10 text-success hover:bg-success/15" : "border-danger/40 bg-danger/10 text-danger hover:bg-danger/15",
        )}
      >
        {revoked ? "Restore licence" : "Revoke licence"}
      </button>
    </div>
  );
}

function ExportPanel({ moment, playing, revoked, aspect }: { moment: number; playing: boolean; revoked: boolean; aspect: (typeof ASPECTS)[number] }) {
  const [p, setP] = useState(0);
  const m = MOMENTS[moment]!;
  useEffect(() => {
    if (revoked) return;
    if (!playing || prefersReducedMotion()) {
      const id = window.requestAnimationFrame(() => setP(1));
      return () => window.cancelAnimationFrame(id);
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / 4200);
      setP(next);
      if (next < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, revoked, moment]);

  const shown = revoked ? 0 : p;
  const done = !revoked && shown >= 1;
  const t = shown * m.seconds;
  const file = `m${moment + 1}_${aspect.id.replace(":", "x")}.mp4`;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4 font-mono text-[11px] text-subtle tabular">
        <span>{revoked ? "Blocked: licence revoked" : `frame=${String(Math.round(t * 25)).padStart(4, " ")} time=${clock(t, false)}.${String(Math.floor((t % 1) * 100)).padStart(2, "0")}`}</span>
        <span>{revoked ? "0%" : `${Math.round(shown * 100)}%`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div className={cn("h-full origin-left rounded-full", revoked ? "bg-danger" : "bg-accent")} style={{ transform: `scaleX(${revoked ? 1 : shown})` }} />
      </div>
      <ul className="grid gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">
        {[
          [file, `${aspect.px} · ${m.seconds}.0 s`],
          [`m${moment + 1}.srt`, "Captions"],
          ["rights-certificate.pdf", "In the ZIP package"],
          ["Delivery", "Download · ZIP · signed webhook"],
        ].map(([k, v]) => (
          <li key={k} className="flex items-center gap-2">
            <span className={cn("grid size-4 place-items-center rounded-full", done ? "bg-success/15 text-success" : "bg-foreground/10 text-subtle")}>
              <Check className="size-3" aria-hidden />
            </span>
            <span className="font-mono text-[12px]">{k}</span>
            <span className="truncate text-subtle">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The "footage": a lit studio plate drawn in CSS. An electric-blue key light from camera left, a blood-red
 * rim light from the right, a floor falloff and a soft vignette. Static, so it costs nothing to keep on
 * screen, and it is obviously a stand-in rather than a stock video pretending to be a customer's.
 */
function StudioLight() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 bg-[#07070a]">
      {/* key light: electric blue, entering from frame left */}
      <div className="absolute inset-0 bg-[radial-gradient(62%_95%_at_-4%_42%,rgb(46_91_255/0.62),rgb(46_91_255/0.12)_45%,transparent_72%)]" />
      {/* rim light: blood red, entering from frame right */}
      <div className="absolute inset-0 bg-[radial-gradient(48%_85%_at_104%_36%,rgb(200_16_46/0.55),rgb(200_16_46/0.1)_45%,transparent_70%)]" />
      {/* cyclorama: the floor horizon and a soft pool of light on it */}
      <div className="absolute inset-x-0 top-[66%] h-px bg-[linear-gradient(90deg,rgb(107_144_255/0.35),rgb(255_255_255/0.08)_50%,rgb(255_65_87/0.3))]" />
      <div className="absolute inset-x-0 top-[66%] bottom-0 bg-[radial-gradient(45%_70%_at_50%_0%,rgb(255_255_255/0.05),transparent_70%)]" />
      {/* lens vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(130%_100%_at_50%_45%,transparent_50%,rgb(6_6_8/0.85)_100%)]" />
    </div>
  );
}
