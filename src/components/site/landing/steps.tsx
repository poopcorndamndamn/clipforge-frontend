"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { STEPS } from "./content";
import { prefersReducedMotion, Reveal, ScrollTrigger, SplitHeading } from "./motion";

/**
 * "How it works" as a short film: the section pins, letterbox bars close in, and each step plays as a scene
 * with its own small product artifact while a scene counter and timecode run in the HUD. Without JS, under
 * reduced motion, or on small screens it is a plain ordered list with the same artifacts.
 */
export function Steps() {
  const [film, setFilm] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
    const sync = () => setFilm(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <section id="how-it-works" className="scroll-mt-16 border-t border-border">
      <div className="mx-auto max-w-7xl px-5 pb-10 pt-24 md:px-8 md:pt-36">
        <p className="eyebrow text-accent">How it works</p>
        <SplitHeading
          className="mt-5 max-w-5xl text-[clamp(36px,5.6vw,84px)] font-medium leading-[0.98] tracking-[-0.04em]"
          parts={[{ text: "From long recording to approved clip, with a" }, { text: "paper trail", className: "font-serif-i text-accent" }]}
        />
      </div>
      {film ? <Film /> : <StackedSteps />}
    </section>
  );
}

function StackedSteps() {
  return (
    <Reveal as="ol" className="mx-auto grid max-w-7xl gap-4 px-5 pb-24 md:grid-cols-2 md:px-8 md:pb-32">
      {STEPS.map((s, i) => (
        <li key={s.title} data-reveal className="grid gap-5 rounded-3xl border border-border bg-surface p-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-subtle">
              Scene {String(i + 1).padStart(2, "0")} · {s.tag}
            </p>
            <h3 className="mt-3 text-[24px] font-medium tracking-[-0.025em]">{s.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
          </div>
          <Artifact index={i} live />
        </li>
      ))}
    </Reveal>
  );
}

function Film() {
  const track = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const tc = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(0);
  const n = STEPS.length;

  useEffect(() => {
    const el = track.current;
    if (!el || prefersReducedMotion()) return;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        const p = self.progress;
        setActive(Math.min(n - 1, Math.floor(p * n)));
        if (rail.current) rail.current.style.transform = `scaleX(${p})`;
        if (tc.current) {
          const t = p * 3492;
          tc.current.textContent = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), Math.floor(t % 60)].map((x) => String(x).padStart(2, "0")).join(":");
        }
      },
    });
    return () => st.kill();
  }, [n]);

  return (
    <div ref={track} className="relative" style={{ height: `${n * 85 + 15}vh` }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* letterbox */}
        <div aria-hidden className="absolute inset-x-0 top-0 z-20 h-[8svh] border-b border-border bg-background" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 z-20 h-[8svh] border-t border-border bg-background" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_50%_at_75%_50%,rgb(46_91_255/0.10),transparent_70%),radial-gradient(30%_40%_at_95%_80%,rgb(200_16_46/0.08),transparent_70%)]" />

        <div className="mx-auto grid h-full max-w-7xl grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-12 px-8 py-[12svh]">
          <ol className="relative h-[60svh]">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                aria-current={i === active ? "step" : undefined}
                className={cn(
                  "absolute inset-0 flex flex-col justify-center transition-[opacity,transform] duration-500 ease-[var(--ease-out)]",
                  i === active ? "translate-y-0 opacity-100" : i < active ? "pointer-events-none -translate-y-6 opacity-0" : "pointer-events-none translate-y-6 opacity-0",
                )}
              >
                <span aria-hidden className="font-poster text-outline text-[clamp(120px,15vw,230px)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.18em] text-accent">{s.tag}</p>
                <h3 className="mt-3 text-[clamp(30px,3.4vw,52px)] font-medium leading-[1] tracking-[-0.035em]">{s.title}</h3>
                <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="relative h-[60svh]">
            {STEPS.map((s, i) => (
              <div
                key={s.title}
                aria-hidden={i !== active}
                className={cn(
                  "absolute inset-0 flex items-center transition-[opacity,transform] duration-500 ease-[var(--ease-out)]",
                  i === active ? "scale-100 opacity-100" : "pointer-events-none scale-[0.97] opacity-0",
                )}
              >
                <Artifact index={i} live={i === active} />
              </div>
            ))}
          </div>
        </div>

        {/* HUD */}
        <div aria-hidden className="absolute inset-x-0 bottom-[8svh] z-30 mx-auto flex max-w-7xl items-center gap-5 px-8 pb-5 font-mono text-[10.5px] uppercase tracking-[0.18em] text-subtle">
          <span>
            Scene {String(active + 1).padStart(2, "0")}/{String(n).padStart(2, "0")}
          </span>
          <div className="relative h-px flex-1 bg-border-strong">
            <div ref={rail} className="absolute inset-0 origin-left bg-accent" style={{ transform: "scaleX(0)" }} />
            {STEPS.map((_, i) => (
              <span key={i} className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-border-strong" style={{ left: `${(i / n) * 100}%` }} />
            ))}
          </div>
          <span className="tabular">
            TC <span ref={tc}>00:00:00</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ one small, honest artifact per step */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("w-full rounded-3xl border border-border-strong bg-surface p-5 shadow-[0_30px_90px_-50px_rgb(46_91_255/0.6)]", className)}>{children}</div>;
}
const Row = ({ k, v, accent }: { k: string; v: string; accent?: boolean }) => (
  <div className="flex items-center justify-between gap-4 border-b border-border py-2.5 text-[13.5px] last:border-0">
    <span className="text-subtle">{k}</span>
    <span className={cn("truncate text-right", accent ? "text-accent" : "text-foreground")}>{v}</span>
  </div>
);

function Artifact({ index, live }: { index: number; live: boolean }) {
  switch (index) {
    case 0:
      return (
        <Card>
          <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
            <span>ep42_master.mov · 58:12</span>
            <span className="text-accent">Resumable</span>
          </div>
          <div className="mt-4 grid grid-cols-12 gap-1">
            {Array.from({ length: 48 }, (_, i) => (
              <span
                key={i}
                className={cn("h-5 rounded-[4px]", i < 31 ? "bg-accent/70" : "bg-surface-3")}
                style={live && i < 31 ? { animation: `cf-fade 300ms ${i * 18}ms both` } : undefined}
              />
            ))}
          </div>
          <div className="mt-4 space-y-0">
            <Row k="Chunks verified" v="31 of 48" />
            <Row k="Ownership declared by" v="j.mensah · 14:02 UTC" />
            <Row k="Source" v="Studio master, client delivery" />
          </div>
        </Card>
      );
    case 1:
      return (
        <Card>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Licence LIC-0142 · example</p>
          <div className="mt-3">
            <Row k="Holder" v="Hightide Audio" />
            <Row k="Territories" v="Worldwide" />
            <Row k="Permitted uses" v="Social short-form, promotional" />
            <Row k="Derivative rights" v="Granted" accent />
            <Row k="Expires" v="31 Mar 2027" />
            <Row k="Evidence" v="signed_agreement.pdf" />
          </div>
        </Card>
      );
    case 2:
      return (
        <Card>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Transcript · Whisper · local</p>
          <ul className="mt-3 space-y-2">
            {[
              ["00:03:31", "Let's start with where the footage actually came from."],
              ["00:04:04", "So why does nobody check the licence before the edit?"],
              ["00:04:38", "Most teams only find out after they publish."],
            ].map(([t, l], i) => (
              <li key={t} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-[13.5px]" style={live ? { animation: `cf-enter 360ms var(--ease-out) ${i * 90}ms both` } : undefined}>
                <span className="font-mono text-[11px] text-subtle">{t}</span>
                <span className={i === 1 ? "text-foreground" : "text-muted"}>{l}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-[12.5px] text-success">
            <Check className="size-3.5" aria-hidden /> Checkpoint at 00:10:00 saved. A restart resumes here.
          </div>
        </Card>
      );
    case 3:
      return (
        <Card>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Suggested moments · ranked</p>
          <ul className="mt-3 space-y-2">
            {[
              ["Strong hook", "Opens on a direct question", 91],
              ["Clear takeaway", "States one idea the viewer can act on", 87],
              ["Topic shift", "A new topic begins at this sentence", 82],
            ].map(([label, reason, score], i) => (
              <li key={label} className="rounded-2xl border border-border bg-surface-2 p-3" style={live ? { animation: `cf-enter 360ms var(--ease-out) ${i * 90}ms both` } : undefined}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-serif-i text-[18px] text-accent">{label}</span>
                  <span className="font-mono text-[11px] text-subtle">score {score}</span>
                </div>
                <p className="mt-0.5 text-[13px] text-muted">{reason}</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full origin-left rounded-full bg-accent" style={{ transform: `scaleX(${Number(score) / 100})` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      );
    case 4:
      return (
        <Card>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Editor · M1 · 00:04:04 to 00:04:38</p>
          <div className="relative mt-4 h-12 rounded-xl border border-border bg-surface-2">
            <div className="absolute inset-y-1 left-[18%] right-[30%] rounded-lg border-2 border-accent bg-accent/10">
              <span className="absolute -left-1 top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent" />
              <span className="absolute -right-1 top-1/2 h-6 w-1.5 -translate-y-1/2 rounded-full bg-accent" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {["9:16", "4:5", "1:1", "16:9"].map((a, i) => (
              <span key={a} className={cn("rounded-full border px-3 py-1 font-mono text-[11px]", i === 0 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
                {a}
              </span>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-border bg-background/60 px-3 py-2 text-[13.5px]">
            <span className="font-mono text-[11px] text-subtle">00:04:06.12 → 00:04:07.80 </span> nobody check the licence
          </div>
        </Card>
      );
    default:
      return (
        <Card>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">Approval · export E-0211</p>
          <div className="mt-3">
            <Row k="Requested by" v="Editor" />
            <Row k="Approved by" v="Rights manager" accent />
            <Row k="Rights re-checked" v="At render, approval, every download" />
            <Row k="Delivered as" v="ZIP with rights certificate" />
          </div>
          <p className="mt-4 rounded-xl border border-danger/25 bg-danger/[0.07] px-3 py-2 text-[12.5px] text-danger">
            Revoke LIC-0142 and this export stops downloading everywhere.
          </p>
        </Card>
      );
  }
}
