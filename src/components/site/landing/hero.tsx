"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DropBar } from "./drop-bar";
import { RollText } from "./roll-text";
import { gsap, prefersReducedMotion } from "./motion";
import { Stage } from "./stage";

// What the hour becomes. The first entry completes the sentence the accessible heading reads.
const OUTPUTS = ["short-form clips", "podcast moments", "lecture shorts", "trailer cuts", "interview reels"];

function SwapWord() {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const sync = () => setRun(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  useEffect(() => {
    if (!run) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % OUTPUTS.length), 2600);
    return () => window.clearInterval(t);
  }, [run]);

  return (
    <motion.span
      layout
      transition={{ type: "spring", duration: 0.5, bounce: 0 }}
      className="relative inline-flex h-[1.06em] items-center overflow-hidden rounded-full border border-accent/40 bg-[linear-gradient(180deg,rgb(64_112_255/0.22),rgb(46_91_255/0.08))] px-[0.34em] align-[-0.06em] shadow-[0_0_0_1px_rgb(255_255_255/0.05)_inset,0_18px_50px_-20px_rgb(46_91_255/0.9)]"
      style={{ borderRadius: 999 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={OUTPUTS[i]}
          layout="position"
          initial={{ y: "70%", opacity: 0, filter: "blur(6px)" }}
          animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "-70%", opacity: 0, filter: "blur(6px)" }}
          transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
          className="font-serif-i block whitespace-nowrap pb-[0.04em] text-[0.86em] leading-none text-accent-strong"
        >
          {OUTPUTS[i]}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}

const LINE_1 = ["Turn", "hour-long", "video"];

export function Hero() {
  const root = useRef<HTMLElement>(null);

  // Composed intro. Headline, drop bar and links are real, usable DOM from the first frame; this only
  // choreographs their arrival. Under reduced motion everything is simply there.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const done = { clearProps: "transform,opacity,visibility,clipPath" };
      gsap
        .timeline({ defaults: { ease: "expo.out", duration: 1.2 } })
        .fromTo("[data-hero='glow']", { autoAlpha: 0, scale: 1.15 }, { autoAlpha: 1, scale: 1, duration: 2.2, ...done }, 0)
        .fromTo("[data-hero='eyebrow']", { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.8, ...done }, 0.05)
        .fromTo("[data-hero-word]", { yPercent: 115 }, { yPercent: 0, stagger: 0.07, ...done }, 0.12)
        .fromTo("[data-hero='serif']", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, ...done }, 0.5)
        .fromTo("[data-hero='sub']", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1, ...done }, 0.62)
        .fromTo("[data-hero='bar']", { autoAlpha: 0, y: 18, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1, ...done }, 0.72)
        .fromTo("[data-hero='alt'] > *", { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, stagger: 0.06, duration: 0.8, ...done }, 0.85)
        .fromTo(
          "[data-hero='stage']",
          { autoAlpha: 0, y: 80, clipPath: "inset(8% 6% 0% 6% round 28px)" },
          { autoAlpha: 1, y: 0, clipPath: "inset(0% 0% 0% 0% round 28px)", duration: 1.6, ...done },
          0.8,
        );
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className="relative overflow-hidden pb-24 md:pb-32">
      {/* light: an electric-blue key from the left, a blood-red rim from the right (static, no canvas) */}
      <div aria-hidden data-hero="glow" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[1000px]">
        <div className="absolute inset-0 bg-[radial-gradient(42%_46%_at_18%_30%,rgb(46_91_255/0.22),transparent_72%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(36%_42%_at_86%_36%,rgb(200_16_46/0.18),transparent_72%)]" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_top,var(--bg),transparent)]" />
      </div>

      <div className="mx-auto max-w-7xl px-5 pt-[clamp(40px,8vh,96px)] text-center md:px-8">
        <p data-hero="eyebrow" className="eyebrow inline-flex items-center gap-2.5 rounded-full border border-border-strong bg-surface/70 px-3.5 py-1.5 text-muted">
          <span className="live-dot text-danger" aria-hidden />
          Rights-aware clipping · runs on your infrastructure
        </p>

        <h1 className="mx-auto mt-7 text-foreground">
          <span className="sr-only">Turn hour-long video into short-form clips with the rights to back it up.</span>
          <span aria-hidden className="block">
            <span className="font-poster block text-[clamp(48px,7.6vw,132px)]">
              {LINE_1.map((w, i) => (
                <span key={w}>
                  {i > 0 && " "}
                  <span className="mask">
                    <span data-hero-word className="inline-block will-change-transform">
                      {w}
                    </span>
                  </span>
                </span>
              ))}
            </span>
            <span className="font-poster mt-[0.04em] flex flex-wrap items-center justify-center gap-x-[0.24em] gap-y-2 text-[clamp(48px,7.6vw,132px)]">
              <span className="mask">
                <span data-hero-word className="inline-block will-change-transform">
                  into
                </span>
              </span>
              <SwapWord />
            </span>
            <span data-hero="serif" className="font-serif-i mt-4 block text-[clamp(30px,4.2vw,68px)] leading-none text-blood">
              with the rights to back it up.
            </span>
          </span>
        </h1>

        <p data-hero="sub" className="mx-auto mt-6 max-w-2xl text-[16px] leading-relaxed text-muted md:text-[18px]">
          Upload authorised footage, let CLIPFORGE transcribe the whole recording and surface the best moments, edit subtitles and framing, and export finished MP4s. Licence scope, territory and expiry
          are enforced before anything is released.
        </p>

        <div data-hero="bar" className="mx-auto mt-8 max-w-[640px]">
          <DropBar id="hero-drop" />
        </div>

        <div data-hero="alt" className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em] text-subtle">
          <Link href="/contact" className="roll-trigger inline-flex items-center gap-1.5 text-foreground/85 hover:text-foreground">
            <RollText text="Request a pilot" />
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
          <span>CPU only · no GPU</span>
          <span>Nothing published automatically</span>
        </div>
      </div>

      <div data-hero="stage" className="mx-auto mt-16 max-w-[1240px] px-3 sm:px-5 md:mt-24 md:px-8">
        <Stage />
      </div>
    </section>
  );
}
