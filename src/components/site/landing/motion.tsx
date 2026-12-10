"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useLayoutEffect } from "react";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

/** True when the visitor asked for less motion. Read on the client only. */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** useLayoutEffect on the client, useEffect on the server (no warning during SSR). */
export const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

let current: Lenis | null = null;
/** The running Lenis instance, if smooth scrolling is on (so overlays can pause it). */
export function getLenis(): Lenis | null {
  return current;
}

/**
 * Lenis is the site's only smooth-scroll engine. It drives GSAP's ticker so ScrollTrigger and Lenis read the same
 * scroll position every frame. Anchor links are left to the browser and Next (html scroll-padding-top handles the
 * floating header), so only one thing ever scrolls to a hash. Skipped under reduced motion; destroyed on unmount.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const lenis = new Lenis({ duration: 1.1, easing: (t) => 1 - Math.pow(1 - t, 4), autoRaf: false, stopInertiaOnNavigate: true });
    current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    // fonts and late layout change measurements: refresh once they settle
    const refresh = () => ScrollTrigger.refresh();
    document.fonts?.ready.then(refresh);
    window.addEventListener("load", refresh);
    return () => {
      window.removeEventListener("load", refresh);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      if (current === lenis) current = null;
    };
  }, []);
  return null;
}
