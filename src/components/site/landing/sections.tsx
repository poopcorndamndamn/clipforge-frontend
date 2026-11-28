"use client";

import { ArrowUpRight, Check, Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FAQ, FEATURES, SEGMENTS } from "./content";
import { DropBar } from "./drop-bar";
import { RollText } from "./roll-text";
import { Reveal, SplitHeading } from "./motion";

const H2 = "text-[clamp(36px,5.2vw,76px)] font-medium leading-[0.98] tracking-[-0.04em]";

/* ------------------------------------------------------------------ what goes in, what comes out */
const INPUTS = ["Podcasts", "Lectures", "Keynotes", "Interviews", "Trailers", "Webinars", "Archive"];
const OUTPUTS = ["9:16", "4:5", "1:1", "16:9", "Burned-in captions", "SRT", "ZIP + rights certificate", "Signed webhook"];

export function SourceMarquee() {
  return (
    <section aria-label="What goes in and what comes out" className="cf-marquee-host relative overflow-hidden border-y border-border py-10 md:py-14">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent md:w-48" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent md:w-48" />
      <p className="sr-only">In: {INPUTS.join(", ")}, up to 60 minutes each. Out: {OUTPUTS.join(", ")}.</p>
      <div aria-hidden className="space-y-3">
        <div className="flex items-center gap-4 px-5 font-mono text-[10.5px] uppercase tracking-[0.2em] text-subtle md:px-8">
          <span className="text-accent">In</span> Up to 60 minutes, authorised
        </div>
        <div className="cf-marquee flex w-max items-center gap-10 [--marquee-duration:48s]">
          {[...INPUTS, ...INPUTS].map((t, i) => (
            <span key={i} className={cn("text-[clamp(56px,8vw,120px)]", i % 2 ? "font-serif-i text-blood" : "font-poster text-foreground")}>
              {t}
            </span>
          ))}
        </div>
        <div className="cf-marquee flex w-max items-center gap-8 [--marquee-duration:42s] [animation-direction:reverse]">
          {[...OUTPUTS, ...OUTPUTS].map((t, i) => (
            <span key={i} className="flex items-center gap-8 font-serif-i text-[clamp(26px,3.2vw,46px)] text-muted">
              {t}
              <span className="size-1.5 rotate-45 bg-accent" />
            </span>
          ))}
        </div>
        <div className="flex items-center justify-end gap-4 px-5 font-mono text-[10.5px] uppercase tracking-[0.2em] text-subtle md:px-8">
          Real MP4s, rendered by FFmpeg <span className="text-accent">Out</span>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ capabilities as a running index */
export function FeatureIndex() {
  return (
    <section id="features" className="scroll-mt-16">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-36">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="eyebrow text-accent">Features</p>
            <SplitHeading
              className={cn("mt-5 max-w-4xl", H2)}
              parts={[{ text: "Everything a rights-conscious editing team needs," }, { text: "nothing it doesn't.", className: "font-serif-i text-muted" }]}
            />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-subtle">08 capabilities</p>
        </div>

        <Reveal as="ol" className="mt-16 border-t border-border" stagger={0.05}>
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} data-reveal className="group relative isolate grid gap-3 border-b border-border py-8 md:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-10">
              {/* hover: an electric line runs across the row (compositor-only, fine pointers only) */}
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-[-1px] h-px origin-left scale-x-0 bg-[linear-gradient(90deg,transparent,var(--accent),transparent)] transition-transform duration-700 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:scale-x-100"
              />
              <span className="font-mono text-[12px] text-subtle transition-colors duration-200 group-hover:text-accent">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="flex items-start gap-3 text-[clamp(24px,2.6vw,36px)] font-medium leading-[1.05] tracking-[-0.03em] transition-transform duration-500 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:translate-x-1.5">
                <Icon className="mt-1.5 size-5 shrink-0 text-accent" aria-hidden />
                {title}
              </h3>
              <p className="max-w-lg text-[15px] leading-relaxed text-muted">{text}</p>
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
    <section className="border-t border-border">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-36">
        <p className="eyebrow text-accent">Who it&apos;s for</p>
        <SplitHeading
          className={cn("mt-5 max-w-4xl", H2)}
          parts={[{ text: "Teams that repurpose content they" }, { text: "don't always own outright", className: "font-serif-i text-accent" }]}
        />
        <Reveal as="ul" className="mt-16 grid gap-4 md:grid-cols-2" stagger={0.08}>
          {SEGMENTS.map(([t, d], i) => (
            <li key={t} data-reveal className="group relative overflow-hidden rounded-3xl border border-border bg-surface p-7 md:p-9">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-6 font-poster text-outline text-[150px] opacity-60 transition-transform duration-700 ease-[var(--ease-out)] [@media(hover:hover)]:group-hover:-translate-x-3">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-poster relative text-[clamp(34px,3.6vw,52px)]">{t}</h3>
              <p className="relative mt-4 max-w-sm text-[15px] leading-relaxed text-muted">{d}</p>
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
    <section id="pilot" className="scroll-mt-16 border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="eyebrow text-accent">Pilot programme</p>
          <SplitHeading className={cn("mt-5", H2)} parts={[{ text: "We're onboarding a" }, { text: "small number of teams", className: "font-serif-i text-accent" }]} />
          <p className="mt-6 max-w-xl text-[16px] leading-relaxed text-muted">
            CLIPFORGE is available to pilot customers now. We&apos;ll help you load your real licences, deploy it where your footage lives, and measure hours saved and rights incidents caught. There&apos;s no
            self-serve billing yet. Pricing is agreed with each pilot team.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="primary" size="lg" className="rounded-full">
              <Link href="/contact">Talk to us</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="roll-trigger rounded-full">
              <Link href="/security">
                <RollText text="Read the security overview" />
              </Link>
            </Button>
          </div>
        </div>
        {/* a slate: the pilot's terms written on the clapper */}
        <Reveal className="overflow-hidden rounded-3xl border border-border-strong bg-surface shadow-[0_40px_100px_-50px_rgb(46_91_255/0.6)]">
          <div aria-hidden className="h-10 bg-[repeating-linear-gradient(-55deg,var(--fg)_0_18px,var(--bg)_18px_36px)]" />
          <div className="grid grid-cols-3 border-b border-border font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle">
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
    <section id="faq" className="scroll-mt-16 border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="eyebrow text-accent">FAQ</p>
          <SplitHeading className={cn("mt-5", H2)} parts={[{ text: "Straight" }, { text: "answers", className: "font-serif-i text-accent" }]} />
        </div>
        <div className="border-t border-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="cf-details group border-b border-border [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-[19px] font-medium tracking-[-0.02em] transition-colors duration-150 hover:text-accent md:text-[22px]">
                {q}
                <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border-strong text-muted transition-[transform,background-color,color,border-color] duration-300 ease-[var(--ease-out)] group-open:rotate-45 group-open:border-foreground group-open:bg-foreground group-open:text-background">
                  <Plus className="size-4" aria-hidden />
                </span>
              </summary>
              <div className="cf-details-body">
                <div>
                  <p className="max-w-2xl pb-7 text-[15.5px] leading-relaxed text-muted">{a}</p>
                </div>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ final call: two lights */
export function FinalCta() {
  return (
    <section id="final-cta" className="relative isolate overflow-hidden border-t border-border">
      {/* two-light finale: electric blue from the left, blood red from the right */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_70%_at_12%_60%,rgb(46_91_255/0.38),transparent_70%),radial-gradient(44%_64%_at_90%_40%,rgb(200_16_46/0.32),transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_50%_50%,transparent_40%,rgb(6_6_8/0.85)_100%)]" />
      <div className="mx-auto flex min-h-[92svh] max-w-7xl flex-col justify-center px-5 py-28 text-center md:px-8">
        <p className="eyebrow inline-flex items-center justify-center gap-2.5 text-foreground/70">
          <span className="live-dot text-danger" aria-hidden /> Your next hour of footage
        </p>
        <h2 className="mt-6">
          <span className="font-poster block text-[clamp(60px,11vw,190px)]">Ship the clips.</span>
          <span className="font-serif-i mt-3 block text-[clamp(34px,5.6vw,92px)] leading-none text-blood">Keep the paper trail.</span>
        </h2>
        <p className="mx-auto mt-8 max-w-xl text-[16px] text-foreground/75">Create a workspace and process your first recording, or tell us about your catalogue and we&apos;ll set up a pilot.</p>
        <div className="mx-auto mt-10 w-full max-w-[640px]">
          <DropBar />
        </div>
        <Link href="/contact" className="roll-trigger mx-auto mt-6 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/80 hover:text-foreground">
          <RollText text="Request a pilot" />
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
