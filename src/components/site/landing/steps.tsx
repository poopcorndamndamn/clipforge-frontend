"use client";

import { Check, Download, FileVideo, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ClipCard } from "./clip-card";
import { CLIPS, STEPS } from "./content";
import { gsap, prefersReducedMotion, ScrollTrigger, useIsoLayoutEffect } from "./motion";

// Small, faithful sketches of the app at each step. Labels are what the product shows; numbers are an example run.

function UploadScreen() {
  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <span className="rounded-full bg-foreground px-3 py-1 text-[11px] font-semibold text-background">Upload to server</span>
        <span className="rounded-full border border-border-strong px-3 py-1 text-[11px] text-muted">Clip on this device</span>
      </div>
      <div className="rounded-xl border border-border bg-surface-2 p-4">
        <div className="flex items-center gap-3">
          <FileVideo className="size-5 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium">founders-podcast-ep41.mp4</div>
            <div className="timecode text-[11px] text-subtle">58:12 · 2.4 GB · 1920×1080</div>
          </div>
          <span className="timecode text-[12px] text-foreground">71%</span>
        </div>
        <div className="mt-4 grid grid-cols-24 gap-[3px]">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className={cn("h-2 rounded-[2px]", i < 17 ? "bg-foreground" : i === 17 ? "animate-pulse bg-accent" : "bg-surface-3")} />
          ))}
        </div>
        <div className="label mt-3 text-subtle">Chunk 18 of 24 · resumes if the connection drops</div>
      </div>
    </div>
  );
}

const LINES = [
  ["00:12:38", "and I think the mistake everyone makes"],
  ["00:12:41", "is treating the opening like a warm-up."],
  ["00:12:44", "The first three seconds decide everything,"],
  ["00:12:47", "so you lead with the thing itself."],
  ["00:12:51", "Not the context. Not the thank-yous."],
];
function TranscribeScreen() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {["Inspect", "Proxy", "Audio", "Transcribe", "Scenes", "Moments"].map((s, i) => (
          <span key={s} className={cn("label flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]", i < 3 ? "border-border text-muted" : i === 3 ? "border-accent/60 text-foreground" : "border-border text-subtle")}>
            {i < 3 ? <Check className="size-3" /> : i === 3 ? <span className="rec-dot" /> : null}
            {s}
          </span>
        ))}
      </div>
      <ol className="space-y-2 rounded-xl border border-border bg-surface-2 p-4">
        {LINES.map(([tc, line], i) => (
          <li key={tc} className={cn("grid grid-cols-[4.6rem_1fr] text-[13px] leading-snug", i === 2 ? "text-foreground" : "text-subtle")}>
            <span className="timecode text-[11px] text-subtle">{tc}</span>
            <span>
              {i === 2 ? (
                <>
                  The first <span className="rounded bg-accent px-1 text-on-accent">three</span> seconds decide everything,
                </>
              ) : (
                line
              )}
            </span>
          </li>
        ))}
      </ol>
      <div className="label text-subtle">Whisper · word-timed · 31% through the recording</div>
    </div>
  );
}

const MOMENTS = [
  { clip: CLIPS[0], title: "Lead with the thing itself", reason: "Strong hook in the first line, one clear takeaway" },
  { clip: CLIPS[4], title: "The part that matters", reason: "Self-contained story with a payoff at the end" },
  { clip: CLIPS[12], title: "What happens next", reason: "Open loop that resolves inside 40 seconds" },
];
function MomentsScreen() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-full border border-border bg-surface-2 py-1.5 pl-3 pr-1.5 text-[12.5px]">
        <Sparkles className="size-3.5 text-accent" />
        <span className="flex-1 truncate text-muted">Find the bit where they talk about pricing</span>
        <span className="rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background">Find</span>
      </div>
      {MOMENTS.map((m) => (
        <div key={m.title} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-2.5">
          <ClipCard clip={m.clip} compact className="w-10" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium">{m.title}</div>
            <div className="truncate text-[11.5px] text-subtle">{m.reason}</div>
          </div>
          <span className="timecode rounded-md bg-surface-3 px-1.5 py-0.5 text-[12px] font-semibold text-accent-strong">{m.clip.score.toFixed(1)}</span>
        </div>
      ))}
    </div>
  );
}

function EditScreen() {
  return (
    <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] gap-4">
      <ClipCard clip={CLIPS[0]} className="w-full" />
      <div className="flex flex-col gap-3">
        <div>
          <div className="label mb-1.5 text-subtle">Frame</div>
          <div className="grid grid-cols-4 gap-1">
            {["9:16", "4:5", "1:1", "16:9"].map((r, i) => (
              <span key={r} className={cn("timecode rounded-md border py-1 text-center text-[11px]", i === 0 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
                {r}
              </span>
            ))}
          </div>
        </div>
        <div>
          <div className="label mb-1.5 text-subtle">Crop follows</div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[12px]">
            <span className="rec-dot" /> Speaker 1
          </span>
        </div>
        <div>
          <div className="label mb-1.5 text-subtle">Captions</div>
          <div className="flex flex-wrap gap-1">
            {["Bold", "Pop in", "Red word"].map((c, i) => (
              <span key={c} className={cn("rounded-full border px-2 py-0.5 text-[11.5px]", i === 2 ? "border-accent/60 text-accent-strong" : "border-border text-muted")}>
                {c}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-auto">
          <div className="relative h-10 rounded-md bg-surface-2">
            <div className="absolute inset-y-0 left-[22%] right-[30%] rounded-md border-2 border-accent bg-accent/10" />
            <div className="absolute inset-y-2 left-2 right-2 flex items-center gap-[2px]">
              {Array.from({ length: 34 }, (_, i) => (
                <span key={i} className="flex-1 rounded-[1px] bg-muted/50" style={{ height: `${20 + ((i * 37) % 70)}%` }} />
              ))}
            </div>
          </div>
          <div className="timecode mt-1.5 flex justify-between text-[10.5px] text-subtle">
            <span>IN 12:44.2</span>
            <span>0:38</span>
            <span>OUT 13:22.6</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ExportScreen() {
  const rows = [
    { r: "9:16", size: "1080×1920", state: "Rendering", pct: 64 },
    { r: "4:5", size: "1080×1350", state: "Ready", pct: 100 },
    { r: "1:1", size: "1080×1080", state: "Queued", pct: 0 },
  ];
  return (
    <div className="space-y-2.5">
      {rows.map((x) => (
        <div key={x.r} className="rounded-xl border border-border bg-surface-2 p-3.5">
          <div className="flex items-center gap-3">
            <span className="timecode w-10 text-[13px] font-semibold">{x.r}</span>
            <span className="timecode flex-1 text-[11.5px] text-subtle">{x.size} · MP4</span>
            {x.state === "Ready" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background">
                <Download className="size-3" /> Download
              </span>
            ) : (
              <span className={cn("label text-[10px]", x.state === "Rendering" ? "text-foreground" : "text-subtle")}>{x.state}</span>
            )}
          </div>
          {x.state === "Rendering" && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full bg-accent" style={{ width: `${x.pct}%` }} />
            </div>
          )}
        </div>
      ))}
      <div className="label pt-1 text-subtle">Progress is the encoder&apos;s real position</div>
    </div>
  );
}

const SCREENS = [UploadScreen, TranscribeScreen, MomentsScreen, EditScreen, ExportScreen];

export function Steps() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useIsoLayoutEffect(() => {
    if (!root.current) return;
    const ctx = gsap.context(() => {
      const items = gsap.utils.toArray<HTMLElement>("[data-step]");
      items.forEach((el, i) => {
        ScrollTrigger.create({ trigger: el, start: "top 60%", end: "bottom 60%", onToggle: (s) => s.isActive && setActive(i) });
      });
      if (!prefersReducedMotion()) {
        gsap.fromTo("[data-steps-head] > span > span", { yPercent: 105 }, { yPercent: 0, duration: 1, stagger: 0.07, ease: "expo.out", scrollTrigger: { trigger: "[data-steps-head]", start: "top 85%" } });
      }
    }, root);
    return () => ctx.revert();
  }, []);

  const Screen = SCREENS[active];
  return (
    <section ref={root} id="how-it-works" data-header="paper" className="paper relative">
      <div className="mx-auto max-w-[1400px] px-5 pb-28 pt-24 md:px-8 md:pb-40 md:pt-32">
        <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-end">
          <h2 data-steps-head aria-label="From long recording to finished clip, in five steps" className="display text-[clamp(2.6rem,6vw,6rem)]">
            {["From long recording", "to finished clip,", "in five steps"].map((l) => (
              <span key={l} aria-hidden className="block overflow-hidden pb-[0.05em]">
                <span className="block">{l}</span>
              </span>
            ))}
          </h2>
          <p className="max-w-sm text-[15px] leading-relaxed text-muted md:justify-self-end">
            The same five steps every time, whether the recording is a podcast, a lecture or a keynote. You stay in control at each one.
          </p>
        </div>

        <div className="mt-16 grid gap-12 lg:mt-24 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-20">
          {/* the monitor: the app at the step you're reading */}
          <div aria-hidden inert className="hidden lg:block">
            <div className="ink sticky top-28 overflow-hidden rounded-[22px] bg-background p-2 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)]">
              <div className="flex items-center justify-between px-3 py-2.5">
                <span className="label flex items-center gap-2 text-muted">
                  <span className="rec-dot" /> Step 0{active + 1} · {STEPS[active].short}
                </span>
                <span className="label text-subtle">Example run</span>
              </div>
              <div className="relative min-h-[430px] rounded-[16px] border border-border bg-surface p-6">
                <div key={active} className="[animation:fade-up_500ms_var(--ease-out)_both]">
                  <Screen />
                </div>
              </div>
            </div>
          </div>

          <ol className="border-t border-border">
            {STEPS.map((s, i) => (
              <li key={s.title} data-step className="grid grid-cols-[4rem_1fr] gap-x-4 border-b border-border py-10 lg:min-h-[44vh] lg:py-14">
                <span className={cn("timecode mt-1 inline-flex h-7 w-11 items-center justify-center rounded-full border text-[12px] transition-colors duration-300", active === i ? "border-foreground bg-foreground text-background" : "border-border-strong text-muted")}>
                  0{i + 1}
                </span>
                <div>
                  <h3 className={cn("display-md text-[clamp(1.6rem,2.6vw,2.4rem)] transition-colors duration-300", active === i ? "text-foreground" : "text-foreground/50 max-lg:text-foreground")}>{s.title}</h3>
                  <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
