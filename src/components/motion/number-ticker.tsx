"use client";

import { animate, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef } from "react";
import { formatNumber } from "@/lib/utils";

const defaultFormat = (n: number) => formatNumber(Math.round(n));

/**
 * Counts up to `value` the first time it scrolls into view, then glides between later values (e.g. when a
 * dashboard refetches). Writes to the DOM directly so React doesn't re-render 60 times a second.
 * Without JavaScript (or under reduced motion) the final value is what renders.
 */
export function NumberTicker({ value, format = defaultFormat, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const fmt = useRef(format);
  useLayoutEffect(() => {
    fmt.current = format;
  });
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();

  // Before the first paint, park the number at zero so the count-up doesn't flash the final value first.
  useLayoutEffect(() => {
    if (reduce || !ref.current) return;
    ref.current.textContent = fmt.current(0);
    shown.current = 0;
  }, [reduce]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = fmt.current(value);
      shown.current = value;
      return;
    }
    if (!inView) return;
    const start = shown.current ?? 0;
    const controls = animate(start, value, {
      duration: start === 0 ? 0.9 : 0.45,
      ease: [0.23, 1, 0.32, 1],
      onUpdate: (v) => {
        el.textContent = fmt.current(v);
        shown.current = v;
      },
    });
    return () => controls.stop();
  }, [value, inView, reduce]);

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}
