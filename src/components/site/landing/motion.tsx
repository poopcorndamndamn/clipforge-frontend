"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useLayoutEffect, useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

export const EASE_OUT = "expo.out";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The marketing site's single smooth-scroll engine (Lenis), driven by GSAP's ticker so ScrollTrigger and
 * Lenis share one clock. Skipped entirely under prefers-reduced-motion. Destroyed on unmount (e.g. when
 * navigating into the app, which uses native scrolling).
 */
export function SmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ duration: 1.05, easing: (t) => 1 - Math.pow(1 - t, 4), anchors: { offset: -72 }, autoRaf: false });
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    // Web fonts change line heights; re-measure every trigger once they are in.
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) ScrollTrigger.refresh();
    });

    return () => {
      cancelled = true;
      gsap.ticker.remove(raf);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);
  return null;
}

/**
 * Heading whose words rise out of an overflow mask, staggered, when it scrolls into view (or immediately
 * with `immediate`). The accessible name is the unsplit string; split words are aria-hidden. Without
 * JavaScript, or under reduced motion, the words are simply visible.
 */
export function SplitHeading({
  as = "h2",
  parts,
  className,
  immediate,
  delay = 0,
  stagger = 0.055,
  id,
}: {
  as?: ElementType;
  parts: { text: string; className?: string }[];
  className?: string;
  immediate?: boolean;
  delay?: number;
  stagger?: number;
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const full = parts.map((p) => p.text).join(" ");

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const words = el.querySelectorAll<HTMLElement>("[data-word]");
      // fromTo with explicit end values + clearProps keeps this idempotent (StrictMode re-runs effects).
      gsap.fromTo(words, { yPercent: 110, y: 0 }, {
        yPercent: 0,
        y: 0,
        clearProps: "transform",
        duration: 1.05,
        ease: EASE_OUT,
        stagger,
        delay,
        scrollTrigger: immediate ? undefined : { trigger: el, start: "top 85%", once: true },
      });
    }, el);
    return () => ctx.revert();
  }, [immediate, delay, stagger]);

  // Precompute a global word index per part so the stagger runs across the whole heading.
  const split = parts.map((p) => p.text.split(/\s+/).filter(Boolean));
  const offsets = split.map((_, pi) => split.slice(0, pi).reduce((n, w) => n + w.length, 0));
  const Tag = as;
  return (
    <Tag ref={ref} className={className} id={id}>
      <span className="sr-only">{full}</span>
      <span aria-hidden>
        {parts.map((part, pi) => (
          <span key={pi} className={part.className}>
            {split[pi]!.map((w, wi) => {
              const i = offsets[pi]! + wi;
              return (
                <span key={i}>
                  {i > 0 && " "}
                  <span className="-mb-[0.1em] inline-block overflow-hidden pb-[0.1em] align-bottom">
                    <span data-word className="inline-block will-change-transform">
                      {w}
                    </span>
                  </span>
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </Tag>
  );
}

/**
 * Fades and lifts direct children (marked with data-reveal) in sequence as the block enters the viewport.
 * Content is visible by default; JS only hides it right before animating.
 */
export function Reveal({ children, className, as = "div", stagger = 0.07, y = 24 }: { children: ReactNode; className?: string; as?: ElementType; stagger?: number; y?: number }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const items = el.querySelectorAll<HTMLElement>("[data-reveal]");
      const targets = items.length ? items : [el];
      gsap.fromTo(
        targets,
        { autoAlpha: 0, y },
        { autoAlpha: 1, y: 0, clearProps: "transform,opacity,visibility", duration: 0.9, ease: EASE_OUT, stagger, scrollTrigger: { trigger: el, start: "top 88%", once: true } },
      );
    }, el);
    return () => ctx.revert();
  }, [stagger, y]);
  const Tag = as;
  return (
    <Tag ref={ref} className={cn(className)}>
      {children}
    </Tag>
  );
}
