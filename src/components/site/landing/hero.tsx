"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ClipCard } from "./clip-card";
import { CLIPS, HERO_WORDS } from "./content";
import { gsap, prefersReducedMotion, useIsoLayoutEffect } from "./motion";

// Scatter pose per card, in card widths (x, y, z) and degrees (rx, ry, rz): an hour of footage, loose in the air.
const SCATTER: [number, number, number, number, number, number][] = [
  [0.6, -1.9, -2, 12, -18, -8],
  [2.3, -1.4, 1, -10, 24, 10],
  [3.8, -2.0, -3, 18, -10, -14],
  [1.4, 0.1, 2.2, -6, 16, 6],
  [3.1, 0.6, -1, 10, -22, -6],
  [4.4, -0.4, 0.5, -16, 12, 18],
  [-0.4, 1.3, -2.5, 20, 14, -12],
  [2.0, 2.0, 1.6, -12, -18, 8],
  [3.9, 1.9, -1.8, 14, 20, -10],
  [1.0, 3.0, 0.8, -8, -26, 14],
  [0.9, 2.6, -3.4, 6, 10, -4],
  [4.8, 2.7, -2, 16, 20, 10],
  [5.3, 0.9, -4, -10, -16, 12],
  [5.0, -2.3, -2.6, 8, 18, -18],
  [-2.6, -2.6, -5, 10, 30, 6],
  [2.8, -0.6, 3.2, -14, -8, -16],
];
const COLS = 4;

function scatterTransform([x, y, z, rx, ry, rz]: (typeof SCATTER)[number]) {
  const u = "var(--cw) * var(--spread)";
  return `translate3d(calc(${u} * ${x}), calc(${u} * ${y}), calc(var(--cw) * ${z})) rotateZ(${rz}deg) rotateY(${ry}deg) rotateX(${rx}deg)`;
}

/** Rotating last word of the headline: letters blur in one by one. Decorative; the h1 carries a fixed word for screen readers. */
function RotatingWord() {
  const [i, setI] = useState(0);
  const [turned, setTurned] = useState(false);
  // the first word waits for its line to rise; every later word starts at once
  const base = turned ? "0ms" : "calc(var(--intro) + 260ms)";
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setTurned(true);
      setI((n) => (n + 1) % HERO_WORDS.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, []);
  const word = HERO_WORDS[i];
  return (
    <span aria-hidden className="relative inline-block text-accent">
      <span key={word} className="inline-block">
        {word.split("").map((ch, k) => (
          <span key={k} className="inline-block [animation:letter-in_700ms_var(--ease-out)_both]" style={{ animationDelay: `calc(${base} + ${k * 45}ms)` }}>
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Live-looking REC timecode in the corner. Decorative. Ticks at 25 fps, and only while it is on screen. */
function RecTimecode() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (prefersReducedMotion() || !el) return;
    const start = performance.now() - (41 * 60 + 12) * 1000;
    const pad = (n: number) => String(n).padStart(2, "0");
    const draw = () => {
      const ms = performance.now() - start;
      const s = Math.floor(ms / 1000);
      el.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(Math.floor((ms % 1000) / 40))}`;
    };
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      window.clearInterval(timer);
      if (e.isIntersecting && e.boundingClientRect.width > 0) timer = window.setInterval(draw, 40);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearInterval(timer);
    };
  }, []);
  return (
    <span aria-hidden className="label flex items-center gap-2 text-muted">
      <span className="rec-dot" />
      REC
      <span ref={ref} className="text-foreground">
        00:41:12:00
      </span>
    </span>
  );
}

export function Hero() {
  const wrap = useRef<HTMLElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);

  // Scroll: the loose cards fly into an ordered, tilted grid while the copy steps out of the way.
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !wrap.current || !stage.current) return;
    const el = wrap.current;
    const ctx = gsap.context(() => {
      el.style.height = "230svh";
      const cards = gsap.utils.toArray<HTMLElement>("[data-card]", stage.current);
      // measure, so the numeric poses GSAP takes over match the CSS poses the server rendered
      const cw = () => cards[0]?.offsetWidth || 160;
      const spread = () => parseFloat(getComputedStyle(el).getPropertyValue("--spread")) || 1;
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.8, invalidateOnRefresh: true },
      });
      tl.to([copy.current, foot.current], { yPercent: -18, autoAlpha: 0, duration: 0.35 }, 0);
      tl.fromTo(stage.current, { rotationX: 0, rotationZ: 0, scale: 1, x: 0 }, { rotationX: 54, rotationZ: -34, scale: 1.18, x: () => (window.innerWidth >= 768 ? -0.06 : -0.02) * window.innerWidth, duration: 1 }, 0);
      cards.forEach((card, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const [sx, sy, sz, srx, sry, srz] = SCATTER[i];
        tl.fromTo(
          card,
          { x: () => sx * cw() * spread(), y: () => sy * cw() * spread(), z: () => sz * cw(), rotationX: srx, rotationY: sry, rotationZ: srz },
          {
            x: () => (col - (COLS - 1) / 2) * cw() * 1.14,
            y: () => (row - 1.5) * cw() * 1.9,
            z: 0,
            rotationX: 0,
            rotationY: 0,
            rotationZ: 0,
            duration: 0.75,
            ease: "power2.inOut",
          },
          0.05 + (i % 5) * 0.04,
        );
      });
    }, el);
    return () => {
      ctx.revert();
      el.style.height = "";
    };
  }, []);

  // Pointer: a small, additive tilt of the whole field. Fine pointers only; resets when the window loses focus.
  useEffect(() => {
    if (prefersReducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches || !tilt.current) return;
    const rx = gsap.quickTo(tilt.current, "rotationX", { duration: 0.9, ease: "power3.out" });
    const ry = gsap.quickTo(tilt.current, "rotationY", { duration: 0.9, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      rx(((e.clientY / window.innerHeight) - 0.5) * -6);
      ry(((e.clientX / window.innerWidth) - 0.5) * 8);
    };
    const reset = () => {
      rx(0);
      ry(0);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", reset);
    document.addEventListener("pointerleave", reset);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", reset);
      document.removeEventListener("pointerleave", reset);
    };
  }, []);

  return (
    <section ref={wrap} data-header="dark" className="hero-vars relative h-svh">
      <div className="sticky top-0 h-svh overflow-hidden">
        {/* the field */}
        <div aria-hidden className="absolute inset-0 [perspective:1400px]">
          <div ref={tilt} className="absolute inset-0 [transform-style:preserve-3d]">
            <div ref={stage} className="absolute left-[52%] top-1/2 [transform-style:preserve-3d] md:left-[56%]">
              {CLIPS.map((c, i) => (
                <div key={c.caption} data-card className="absolute [transform-style:preserve-3d]" style={{ transform: scatterTransform(SCATTER[i]), width: "var(--cw)", marginLeft: "calc(var(--cw) / -2)", marginTop: "calc(var(--cw) * -0.89)" }}>
                  <div className="[animation:card-in_1300ms_var(--ease-out)_both]" style={{ animationDelay: `calc(var(--intro) + ${i * 45}ms)` }}>
                    <ClipCard clip={c} className="shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* legibility: the copy side of the frame is darker */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--bg)_8%,rgb(10_10_10/0.75)_38%,transparent_70%)] max-md:bg-[linear-gradient(180deg,var(--bg)_20%,rgb(10_10_10/0.62)_45%,rgb(10_10_10/0.96)_68%)]" />

        <div className="relative mx-auto flex h-full max-w-[1400px] flex-col px-5 pb-8 pt-28 md:px-8 md:pt-32">
          <div ref={copy}>
            <h1 className="display max-w-[11.5ch] text-[clamp(3rem,7.6vw,7.6rem)]">
              <span className="block overflow-hidden pb-[0.2em] -mb-[0.15em]">
                <span className="block [animation:line-up_1100ms_var(--ease-out)_both] [animation-delay:var(--intro)]">Turn hour-long video</span>
              </span>{" "}
              <span className="block overflow-hidden pb-[0.2em] -mb-[0.15em]">
                <span className="block [animation:line-up_1100ms_var(--ease-out)_both] [animation-delay:calc(var(--intro)+90ms)]">
                  into clips that <span className="sr-only">hook.</span>
                  <RotatingWord />
                </span>
              </span>
            </h1>
          </div>

          <div ref={foot} className="mt-auto flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-md [animation:fade-up_900ms_var(--ease-out)_both] [animation-delay:calc(var(--intro)+300ms)]">
              <p className="text-pretty text-[16px] leading-relaxed text-muted">
                Hilitr finds the best moments, captions them and crops them for the feed, all on your own GPU and CPU. Your video stays on your computer, and there are no charges.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button asChild variant="primary" size="lg">
                  <Link href="/register">
                    Create an account <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="bg-background/60">
                  <Link href="/#on-device">See how it runs</Link>
                </Button>
              </div>
            </div>
            <div className="hidden md:block [animation:fade-up_900ms_var(--ease-out)_both] [animation-delay:calc(var(--intro)+500ms)]">
              <RecTimecode />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
