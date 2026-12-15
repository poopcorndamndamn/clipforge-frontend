"use client";

import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";
import { gsap, prefersReducedMotion, useIsoLayoutEffect } from "../landing/motion";

/**
 * Lines rise into place the first time they scroll into view. Each child line must be its own element.
 * Server render, no JavaScript and reduced motion all show the final state.
 */
export function RiseLines({ children, className, as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "h1" | "h2" }) {
  const ref = useRef<HTMLElement>(null);
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !ref.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-rise] > *", { yPercent: 125 }, { yPercent: 0, duration: 1.1, stagger: 0.08, ease: "expo.out", scrollTrigger: { trigger: ref.current, start: "top 88%" } });
    }, ref);
    return () => ctx.revert();
  }, []);
  return (
    <Tag ref={ref as never} className={cn(className)}>
      {children}
    </Tag>
  );
}

/** One masked line for RiseLines. */
export function Line({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span data-rise className={cn("block overflow-hidden pb-[0.2em] -mb-[0.15em]", className)}>
      <span className="block">{children}</span>{" "}
    </span>
  );
}

/** Fades and lifts a block once when it enters the viewport. */
export function FadeIn({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !ref.current) return;
    const tw = gsap.fromTo(ref.current, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 1, delay, ease: "expo.out", scrollTrigger: { trigger: ref.current, start: "top 90%" } });
    return () => {
      tw.scrollTrigger?.kill();
      tw.kill();
    };
  }, [delay]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
