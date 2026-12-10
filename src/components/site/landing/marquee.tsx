"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { gsap, prefersReducedMotion, useIsoLayoutEffect } from "./motion";

const WORDS = ["Find", "Cut", "Caption", "Reframe", "Ship"];

/** The verbs, enormous. CSS keeps it moving; it pauses whenever it is off screen. */
export function Marquee() {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => (el.dataset.paused = String(!e.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const row = (
    <div className="flex shrink-0 items-center">
      {WORDS.map((w) => (
        <span key={w} className="flex items-center">
          <span className="display px-[0.18em] text-[clamp(4.5rem,15vw,15rem)] leading-[1.05]">{w}</span>
          <span className="mx-[0.25em] inline-block size-[clamp(0.9rem,2.2vw,2rem)] rounded-full bg-accent" />
        </span>
      ))}
    </div>
  );
  return (
    <section data-header="dark" aria-label="Find, cut, caption, reframe, ship" className="relative overflow-hidden border-y border-border/60 py-6">
      <div ref={track} aria-hidden inert className="marquee-track flex w-max" style={{ ["--marquee-duration" as string]: "34s" }}>
        {row}
        {row}
      </div>
    </section>
  );
}

/** Dark gives way to paper in widening bands, like frames wiping over. */
export function StripeWipe() {
  const root = useRef<HTMLDivElement>(null);
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-stripe]", { scaleY: 0 }, { scaleY: 1, ease: "none", stagger: 0.06, scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom 70%", scrub: true } });
    }, root);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={root} aria-hidden data-header="dark" className="flex flex-col justify-end gap-[clamp(6px,1.2vw,14px)] pt-16">
      {[4, 8, 14, 22, 34, 52].map((h, i) => (
        <div key={i} data-stripe className="origin-bottom bg-[var(--plate-paper)]" style={{ height: `clamp(${h / 2}px, ${h / 10}vw, ${h}px)` }} />
      ))}
    </div>
  );
}

/** Pauses every CSS animation inside it while it is off screen. */
export function PauseOffscreen({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // watch the surrounding section: the wrapper itself may have no size (the ring is drawn around a point)
    const io = new IntersectionObserver(([e]) => (el.dataset.paused = String(!e.isIntersecting)));
    io.observe(el.closest("section") ?? el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
