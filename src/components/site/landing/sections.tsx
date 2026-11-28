"use client";

import { ArrowRight, ArrowUpRight, Check, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FAQ, FEATURES, PIPELINE_TICKER, SEGMENTS } from "./content";
import { gsap, prefersReducedMotion, Reveal, SplitHeading } from "./motion";

/* ------------------------------------------------------------------ ticker band */
export function PipelineTicker() {
  const row = [...PIPELINE_TICKER, ...PIPELINE_TICKER];
  return (
    <div className="cf-marquee-host relative overflow-hidden border-b border-border bg-surface/50 py-4" aria-hidden>
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent" />
      <div className="cf-marquee flex w-max items-center gap-8 [--marquee-duration:46s]">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-8 font-mono text-[12px] uppercase tracking-[0.14em] text-muted">
            {t}
            <span className="size-1 rotate-45 bg-accent" />
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ features as an editorial index */
export function FeatureIndex() {
  return (
    <section id="features" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="eyebrow text-accent">Features</p>
            <SplitHeading
              className="mt-4 max-w-3xl font-display text-[clamp(34px,4.6vw,56px)] font-semibold leading-[1] tracking-[-0.04em]"
              parts={[{ text: "Everything a rights-conscious editing team needs," }, { text: "nothing it doesn't", className: "text-muted" }]}
            />
          </div>
          <p className="font-mono text-[12px] text-subtle">08 capabilities</p>
        </div>

        <Reveal as="ol" className="mt-14 grid border-t border-border md:grid-cols-2" stagger={0.06}>
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} data-reveal className="group relative isolate border-b border-border p-6 md:p-8 md:odd:border-r">
              {/* hover sweep: a clip-path wipe, compositor-only, pointer devices only */}
              <span
                aria-hidden
                className="absolute inset-0 -z-10 bg-surface-2/70 [clip-path:inset(0_100%_0_0)] transition-[clip-path] duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:[clip-path:inset(0_0_0_0)]"
              />
              <div className="flex items-start justify-between gap-4">
                <span className="font-mono text-[12px] text-subtle transition-colors duration-200 group-hover:text-accent">{String(i + 1).padStart(2, "0")}</span>
                <Icon className="size-5 text-accent" aria-hidden />
              </div>
              <h3 className="mt-8 font-display text-[22px] font-semibold leading-tight tracking-[-0.025em] md:text-[24px]">{title}</h3>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ who it's for */
export function Segments() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
        <p className="eyebrow text-accent">Who it&apos;s for</p>
        <SplitHeading
          className="mt-4 max-w-3xl font-display text-[clamp(34px,4.6vw,56px)] font-semibold leading-[1] tracking-[-0.04em]"
          parts={[{ text: "Teams that repurpose content they don't always own outright" }]}
        />
        <Reveal as="ul" className="mt-14 border-t border-border" stagger={0.08}>
          {SEGMENTS.map(([t, d], i) => (
            <li key={t} data-reveal className="group grid gap-2 border-b border-border py-7 md:grid-cols-[80px_1fr_1fr] md:items-baseline md:gap-8">
              <span className="font-mono text-[12px] text-subtle" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="flex items-center gap-3 font-display text-[clamp(28px,3.6vw,46px)] font-semibold leading-none tracking-[-0.04em] transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-2">
                {t}
                <ArrowUpRight className="size-6 -translate-x-2 text-accent opacity-0 transition-[opacity,transform] duration-300 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-0 [@media(hover:hover)]:group-hover:opacity-100" aria-hidden />
              </h3>
              <p className="max-w-md text-[15px] leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ pilot */
export function Pilot() {
  return (
    <section id="pilot" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="eyebrow text-accent">Pilot programme</p>
          <SplitHeading className="mt-4 font-display text-[clamp(34px,4.6vw,56px)] font-semibold leading-[1] tracking-[-0.04em]" parts={[{ text: "We're onboarding a small number of teams" }]} />
          <p className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-muted">
            CLIPFORGE is available to pilot customers now. We&apos;ll help you load your real licences, deploy it where your footage lives, and measure hours saved and rights incidents caught. There&apos;s no
            self-serve billing yet — pricing is agreed with each pilot team.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="primary" size="lg">
              <Link href="/contact">Talk to us</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/security">Read the security overview</Link>
            </Button>
          </div>
        </div>
        {/* a slate: the pilot's terms written on the clapper */}
        <Reveal className="overflow-hidden rounded-3xl border border-border bg-surface shadow-pop">
          <div aria-hidden className="h-9 bg-[repeating-linear-gradient(-55deg,var(--accent)_0_18px,var(--bg)_18px_36px)]" />
          <div className="grid grid-cols-3 border-b border-border font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle">
            <span className="border-r border-border px-4 py-3">Prod · Pilot</span>
            <span className="border-r border-border px-4 py-3">Scene · 01</span>
            <span className="px-4 py-3">Take · 01</span>
          </div>
          <ul className="space-y-4 p-6 text-[15px] md:p-8">
            {[
              "Deploy on your infrastructure or a managed environment",
              "Up to 60-minute videos; limits tuned to your needs",
              "Your licences, territories and approval rules configured with you",
              "Direct line to the engineers building it",
            ].map((x) => (
              <li key={x} data-reveal className="flex gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                  <Check className="size-3" strokeWidth={3.5} aria-hidden />
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ FAQ (native <details>, animated) */
export function Faq() {
  return (
    <section id="faq" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow text-accent">FAQ</p>
          <SplitHeading className="mt-4 font-display text-[clamp(34px,4.6vw,56px)] font-semibold leading-[1] tracking-[-0.04em]" parts={[{ text: "Straight answers" }]} />
        </div>
        <div className="border-t border-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="cf-details group border-b border-border [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 font-display text-[19px] font-semibold tracking-[-0.015em] transition-colors duration-150 hover:text-accent md:text-[21px]">
                {q}
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border-strong text-muted transition-[transform,background-color,color,border-color] duration-300 ease-[var(--ease-out)] group-open:rotate-45 group-open:border-accent group-open:bg-accent group-open:text-on-accent">
                  <Plus className="size-4" aria-hidden />
                </span>
              </summary>
              <div className="cf-details-body">
                <div>
                  <p className="max-w-2xl pb-7 text-[15px] leading-relaxed text-muted">{a}</p>
                </div>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ final CTA with a magnetic button */
export function FinalCta() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[70%] bg-[radial-gradient(60%_80%_at_50%_100%,color-mix(in_srgb,var(--accent)_10%,transparent),transparent_70%)]" />
      <div className="mx-auto max-w-7xl px-5 py-28 text-center md:px-8 md:py-40">
        <SplitHeading
          className="display-xl mx-auto max-w-[14ch] text-[clamp(44px,8vw,112px)] font-semibold"
          parts={[{ text: "Ship the clips." }, { text: "Keep the paper trail.", className: "text-accent" }]}
        />
        <p className="mx-auto mt-7 max-w-xl text-[16px] text-muted">Create a workspace and process your first recording, or tell us about your catalogue and we&apos;ll set up a pilot.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Magnetic>
            <Button asChild variant="primary" size="xl" className="group">
              <Link href="/register">
                Create a workspace <ArrowRight className="transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </Magnetic>
          <Button asChild variant="outline" size="xl">
            <Link href="/contact">Request a pilot</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Pulls its child gently toward the pointer (fine pointers only), springs back on leave. */
function Magnetic({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      gsap.killTweensOf(el);
    };
  }, []);
  return (
    <div ref={ref} className="inline-block p-2 -m-2">
      {children}
    </div>
  );
}
