"use client";

import { Check, Sparkles } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { gsap, prefersReducedMotion, ScrollTrigger } from "./motion";

/*
 * The hero's focal piece: an honest, animated *interface diagram* of what CLIPFORGE does to one recording.
 * A playhead sweeps a long timeline (audio, scenes, AI moments); as it crosses a moment, that moment is
 * cut out as a vertical clip on the right with word-timed captions and the rights checks it must pass.
 * It is labelled as an example recording. Every element maps to a real product capability.
 */

const RECORDING_SECONDS = 58 * 60 + 12;
const LOOP_SECONDS = 18;

const MOMENTS = [
  { start: 0.07, end: 0.16, label: "Strong hook", reason: "Opens on a direct question", seconds: 34, caption: "So why does nobody check the licence before the edit?" },
  { start: 0.3, end: 0.4, label: "Clear takeaway", reason: "States one idea the viewer can act on", seconds: 41, caption: "Clear the rights first, then cut as many clips as you like." },
  { start: 0.53, end: 0.61, label: "Topic shift", reason: "A new topic begins at this sentence", seconds: 28, caption: "Here is what changed when we went vertical-first." },
  { start: 0.76, end: 0.86, label: "Quotable", reason: "Short, self-contained line", seconds: 22, caption: "Every clip should carry its own paper trail." },
] as const;

// Deterministic "waveform" so server and client render identically (no Math.random in render).
const BARS = Array.from({ length: 132 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 0.41) * Math.cos(i * 0.137));
  const b = Math.abs(Math.sin(i * 1.7 + 1.3)) * 0.35;
  // Rounded so the server and client serialise identical style strings.
  return Math.round(Math.min(1, 0.18 + a * 0.7 + b * 0.3) * 1000) / 10;
});
const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;
// Whisper transcript excerpt around each moment: [line before, the moment line, line after].
const TRANSCRIPT: [string, string][][] = [
  [["00:02:57", "Thanks for having me, it's been a busy quarter."], ["00:03:31", "Let's start with where the footage actually came from."], [hms(MOMENTS[0].start), MOMENTS[0].caption], ["00:04:38", "Most teams only find out after they publish."], ["00:05:10", "And by then the clip has a hundred thousand views."]],
  [["00:16:12", "We read every contract line by line back then."], ["00:16:49", "The contract said social only, in two markets."], [hms(MOMENTS[1].start), MOMENTS[1].caption], ["00:18:03", "That one habit saves the whole approval chain."], ["00:18:40", "It also makes the client conversation shorter."]],
  [["00:29:20", "Our first year was all landscape, all long-form."], ["00:30:02", "Captions mattered more than the thumbnail."], [hms(MOMENTS[2].start), MOMENTS[2].caption], ["00:31:24", "Framing the speaker changed the retention curve."], ["00:32:05", "We stopped cropping blindly to the centre."]],
  [["00:43:01", "Sign-off was the slowest part of the week."], ["00:43:38", "Approvals used to live in somebody's inbox."], [hms(MOMENTS[3].start), MOMENTS[3].caption], ["00:44:52", "If a licence is revoked, the clip comes down too."], ["00:45:30", "That is the part nobody wants to do by hand."]],
];

const SCENE_CUTS = [0, 0.045, 0.12, 0.2, 0.27, 0.35, 0.44, 0.5, 0.58, 0.66, 0.71, 0.8, 0.9, 0.95, 1];

function hms(fraction: number) {
  const t = Math.round(fraction * RECORDING_SECONDS);
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function timecode(fraction: number) {
  const total = Math.max(0, fraction) * RECORDING_SECONDS;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const f = Math.floor((total % 1) * 25);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}:${String(f).padStart(2, "0")}`;
}
const mmss = (fraction: number) => {
  const t = Math.round(fraction * RECORDING_SECONDS);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export function CuttingRoom() {
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const tcRef = useRef<HTMLSpanElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const [active, setActive] = useState(0);
  const [word, setWord] = useState(-1);
  const activeRef = useRef(0);
  const wordRef = useRef(-1);

  const apply = useCallback((p: number) => {
    if (tcRef.current) tcRef.current.textContent = timecode(p);
    let idx = activeRef.current;
    for (let i = MOMENTS.length - 1; i >= 0; i--) {
      if (p >= MOMENTS[i]!.start) {
        idx = i;
        break;
      }
      if (i === 0) idx = MOMENTS.length - 1; // before the first moment, keep showing the last clip cut
    }
    const m = MOMENTS[idx]!;
    const words = m.caption.split(" ").length;
    const w = p >= m.start && p <= m.end ? Math.min(words - 1, Math.floor(((p - m.start) / (m.end - m.start)) * words)) : p > m.end ? words - 1 : -1;
    if (idx !== activeRef.current) {
      activeRef.current = idx;
      setActive(idx);
    }
    if (w !== wordRef.current) {
      wordRef.current = w;
      setWord(w);
    }
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      gsap.set(head.current, { xPercent: MOMENTS[0].end * 100 });
      apply(MOMENTS[0].end);
      return;
    }
    const ctx = gsap.context(() => {
      // Intro: waveform bars rise from the centre outwards, then the playhead starts rolling.
      gsap.fromTo("[data-bar]", { scaleY: 0.08 }, { scaleY: 1, duration: 0.9, ease: "expo.out", stagger: { each: 0.004, from: "center" }, delay: 0.75, clearProps: "transform" });
      gsap.fromTo("[data-track-label]", { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: "expo.out", stagger: 0.08, delay: 0.7, clearProps: "transform,opacity,visibility" });

      const state = { p: 0 };
      const timeline = gsap.timeline({ repeat: -1, paused: true, delay: 1.2 });
      timeline.to(state, {
        p: 1,
        duration: LOOP_SECONDS,
        ease: "none", // constant motion is linear
        onUpdate: () => {
          gsap.set(head.current, { xPercent: state.p * 100 });
          apply(state.p);
        },
      });
      tl.current = timeline;
      apply(0);

      // Only run while on screen; GSAP's ticker already sleeps in background tabs.
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => (self.isActive ? timeline.play() : timeline.pause()),
      });
    }, el);
    return () => {
      tl.current = null;
      ctx.revert();
    };
  }, [apply]);

  // Pointer / keyboard scrubbing to a moment (additive: the loop resumes when you leave).
  const focusMoment = (i: number) => {
    const m = MOMENTS[i]!;
    const timeline = tl.current;
    if (!timeline) {
      gsap.set(head.current, { xPercent: m.end * 100 });
      apply(m.end);
      return;
    }
    timeline.pause();
    const target = m.start * LOOP_SECONDS + 0.01;
    gsap.to(timeline, { time: target, duration: 0.55, ease: "power3.inOut", overwrite: true, onComplete: () => timeline.pause() });
  };
  const release = () => {
    if (tl.current && !prefersReducedMotion()) tl.current.play();
  };

  useEffect(() => {
    const onBlur = () => tl.current?.pause();
    const onFocus = () => {
      if (root.current && ScrollTrigger.isInViewport(root.current)) tl.current?.play();
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const m = MOMENTS[active]!;

  return (
    <div ref={root} onPointerLeave={release} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_268px]" role="group" aria-label="Example: how one recording becomes rights-checked clips">
      {/* ------------------------------------------------------------ timeline */}
      <div className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-surface/80 shadow-pop">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-3">
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <span className="cf-tally size-1.5 rounded-full bg-danger" aria-hidden />
            Example recording · 58:12 · 1080p
          </span>
          <span className="ml-auto font-mono text-[12px] tracking-[0.04em] text-accent tabular" aria-hidden>
            <span ref={tcRef}>00:00:00:00</span>
          </span>
        </div>

        <div className="relative px-4 pb-4 pt-3">
          {/* ruler */}
          <div className="relative ml-[72px] h-5 font-mono text-[10px] text-subtle" aria-hidden>
            {[0, 10, 20, 30, 40, 50].map((min) => (
              <span key={min} className="tabular absolute -translate-x-1/2" style={{ left: pct((min * 60) / RECORDING_SECONDS) }}>
                {String(min).padStart(2, "0")}:00
              </span>
            ))}
          </div>

          <div className="space-y-2">
            <Track label="Audio">
              <div className="flex h-full items-center gap-[2px]">
                {BARS.map((h, i) => (
                  <span key={i} data-bar className="w-full origin-center rounded-full bg-foreground/25" style={{ height: `${h}%` }} />
                ))}
              </div>
            </Track>
            <Track label="Scenes">
              {SCENE_CUTS.slice(0, -1).map((s, i) => (
                <span
                  key={s}
                  className={cn("absolute inset-y-1 rounded-[3px] border-l border-border-strong", i % 2 ? "bg-surface-3" : "bg-surface-2")}
                  style={{ left: pct(s), width: pct(SCENE_CUTS[i + 1]! - s) }}
                />
              ))}
            </Track>
            <Track label="Moments" tall>
              {MOMENTS.map((mo, i) => (
                <button
                  key={mo.label}
                  type="button"
                  onMouseEnter={() => focusMoment(i)}
                  onFocus={() => focusMoment(i)}
                  onBlur={release}
                  onClick={() => focusMoment(i)}
                  aria-label={`Moment ${i + 1}: ${mo.label}, ${mmss(mo.start)} to ${mmss(mo.end)}. ${mo.reason}.`}
                  aria-pressed={active === i}
                  className={cn(
                    "absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded-md border px-1.5 text-left font-mono text-[10px] font-medium transition-[background-color,border-color,color] duration-200",
                    active === i ? "border-accent bg-accent text-on-accent" : "border-accent/35 bg-accent/[0.07] text-accent hover:border-accent/70",
                  )}
                  style={{ left: pct(mo.start), width: pct(mo.end - mo.start) }}
                >
                  <Sparkles className="size-3 shrink-0" aria-hidden />
                  <span className="truncate">M{i + 1}</span>
                </button>
              ))}
            </Track>
          </div>

          {/* playhead spans all tracks; its wrapper translates by its own width (= track width) */}
          <div className="pointer-events-none absolute bottom-4 left-[88px] right-4 top-8" aria-hidden>
            <div ref={head} className="absolute inset-0">
              <div className="absolute inset-y-0 left-0 w-px bg-accent shadow-[0_0_12px_2px_color-mix(in_srgb,var(--accent)_45%,transparent)]">
                <span className="absolute -left-[5px] -top-1.5 size-[11px] rotate-45 rounded-[2px] bg-accent" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 border-t border-border px-4 py-4">
          <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
            <span>Transcript · Whisper</span>
            <span>Moment {active + 1} of {MOMENTS.length}</span>
          </div>
          <ol key={active} className="space-y-1">
            {TRANSCRIPT[active]!.map(([tc, line], i) => (
              <li
                key={tc}
                className={cn(
                  "grid animate-[cf-enter_420ms_var(--ease-out)_both] grid-cols-[64px_1fr] gap-3 rounded-lg px-2.5 py-2 text-[13px] leading-snug",
                  i === 2 ? "bg-accent/[0.08] text-foreground ring-1 ring-inset ring-accent/30" : "text-muted",
                )}
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <span className={cn("font-mono text-[10.5px] leading-5", i === 2 ? "text-accent" : "text-subtle")}>{tc}</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border bg-surface-2/50 px-4 py-2.5 font-mono text-[10.5px] text-muted">
          <span>
            <span className="text-foreground">{m.label}</span> · {m.reason}
          </span>
          <span className="ml-auto text-subtle">
            {mmss(m.start)} → {mmss(m.end)}
          </span>
        </div>
      </div>

      {/* ------------------------------------------------------------ the cut clip: a true 9:16 frame */}
      <div className="mx-auto w-full max-w-[280px] lg:max-w-none">
        <div
          key={active}
          className="relative flex aspect-[9/16] animate-[cf-clip_620ms_var(--ease-out)_both] flex-col overflow-hidden rounded-2xl border border-border-strong bg-[linear-gradient(170deg,#1d1d19,#0c0c0b_70%)] p-4 shadow-pop"
        >
          <div className="flex items-center justify-between font-mono text-[10px] text-muted">
            <span>CLIP 0{active + 1} · 0:{String(m.seconds).padStart(2, "0")}</span>
            <span className="rounded border border-border-strong px-1.5 py-0.5">9:16</span>
          </div>
          {/* reframing guides: safe area + tracked speaker */}
          <div aria-hidden className="pointer-events-none absolute inset-x-7 bottom-[44%] top-12 rounded-xl border border-dashed border-foreground/10" />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[22%] size-16 -translate-x-1/2 rounded-full border border-foreground/10 bg-foreground/[0.03]" />

          <div className="relative mt-auto space-y-4">
            <p className="font-display text-[19px] font-semibold leading-[1.15] tracking-[-0.02em]">
              {m.caption.split(" ").map((w, i) => (
                <span key={i} className={cn("transition-colors duration-150", i <= word ? "text-foreground" : "text-foreground/30", i === word && "text-accent")}>
                  {w}{" "}
                </span>
              ))}
            </p>
            <ul className="space-y-1.5 rounded-xl border border-border bg-background/70 p-3 text-[11px]">
              {["Licence active and unexpired", "Worldwide · social short-form", "Derivative rights granted", `${m.seconds}s, within the length cap`].map((c, i) => (
                <li key={c} className="flex animate-[cf-enter_420ms_var(--ease-out)_both] items-center gap-2 text-muted" style={{ animationDelay: `${260 + i * 90}ms` }}>
                  <span className="grid size-4 shrink-0 place-items-center rounded-full bg-success/15 text-success">
                    <Check className="size-2.5" strokeWidth={3.5} />
                  </span>
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Track({ label, children, tall }: { label: string; children: React.ReactNode; tall?: boolean }) {
  return (
    <div className="flex items-stretch gap-4">
      <span data-track-label className="w-14 shrink-0 self-center font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
        {label}
      </span>
      <div className={cn("relative min-w-0 flex-1 rounded-md bg-background/60", tall ? "h-9" : "h-8")}>{children}</div>
    </div>
  );
}
