"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { CuttingRoom } from "./cutting-room";
import { gsap, prefersReducedMotion, SplitHeading } from "./motion";

export function Hero() {
  const root = useRef<HTMLElement>(null);

  // Composed intro. Nav, headline and CTAs are real, usable DOM from the first frame; this only
  // choreographs their arrival. Under reduced motion everything is simply there.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "expo.out", duration: 1 } });
      const done = { clearProps: "transform,opacity,visibility,clipPath" };
      tl.fromTo("[data-hero='eyebrow']", { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.7, ...done }, 0)
        .fromTo("[data-hero='sub']", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, ...done }, 0.45)
        .fromTo("[data-hero='cta'] > *", { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, stagger: 0.08, ...done }, 0.55)
        .fromTo(
          "[data-hero='machine']",
          { autoAlpha: 0, y: 48, clipPath: "inset(12% 4% 0% 4% round 20px)" },
          { autoAlpha: 1, y: 0, clipPath: "inset(0% 0% 0% 0% round 20px)", duration: 1.3, ...done },
          0.6,
        )
        .fromTo("[data-hero='meta'] > *", { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, stagger: 0.06, duration: 0.7, ...done }, 0.9);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className="grain relative overflow-hidden border-b border-border">
      <div
        aria-hidden
        className="hairline-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(80%_60%_at_50%_0%,black,transparent_75%)] opacity-60"
      />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 -z-10 size-[620px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_13%,transparent),transparent)]" />

      <div className="mx-auto max-w-7xl px-5 pb-16 pt-12 md:px-8 md:pb-24 md:pt-20">
        <p data-hero="eyebrow" className="eyebrow flex items-center gap-2.5 text-muted">
          <span className="flex items-center gap-1.5 rounded-full border border-danger/30 bg-danger/10 px-2 py-0.5 text-danger">
            <span className="cf-tally size-1.5 rounded-full bg-danger" aria-hidden />
            Rec
          </span>
          For teams who must prove they had the right to publish
        </p>

        <SplitHeading
          as="h1"
          immediate
          delay={0.12}
          className="display-xl mt-7 max-w-[15ch] text-[clamp(44px,8.4vw,124px)] font-semibold"
          parts={[{ text: "Turn hour-long video into short-form clips" }, { text: "with the rights to back it up.", className: "text-accent" }]}
        />

        <div className="mt-10 grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <p data-hero="sub" className="max-w-xl text-[17px] leading-relaxed text-muted">
            Upload authorised footage, let CLIPFORGE transcribe the whole recording and surface the best moments, edit subtitles and framing, and export finished MP4s — while licence scope, territory and expiry
            are enforced before anything is released.
          </p>
          <div data-hero="cta" className="flex flex-wrap items-center gap-3">
            <Button asChild variant="primary" size="xl" className="group">
              <Link href="/register">
                Create a workspace <ArrowRight className="transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="xl">
              <Link href="/contact">Request a pilot</Link>
            </Button>
          </div>
        </div>

        <div data-hero="machine" className="mt-14 md:mt-20">
          <CuttingRoom />
        </div>

        <ul data-hero="meta" className="mt-6 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[11px] uppercase tracking-[0.1em] text-subtle">
          <li>Runs on your infrastructure</li>
          <li>CPU only · no GPU required</li>
          <li>Nothing published automatically</li>
        </ul>
      </div>
    </section>
  );
}
