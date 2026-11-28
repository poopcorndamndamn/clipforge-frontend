"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { STEPS } from "./content";
import { SplitHeading } from "./motion";

/**
 * "How it works": a sticky left column whose big step counter and progress rail follow the step currently
 * in the middle of the viewport. Steps are a plain ordered list, so the content is complete without JS.
 */
export function Steps() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    items.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section id="how-it-works" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow text-accent">How it works</p>
          <SplitHeading className="mt-4 font-display text-[clamp(34px,4.6vw,56px)] font-semibold leading-[1] tracking-[-0.04em]" parts={[{ text: "From long recording to approved clip, with a paper trail" }]} />
          <div className="mt-12 hidden items-end gap-5 lg:flex" aria-hidden>
            <div className="display-xl tabular text-[120px] font-bold text-accent">
              <span key={active} className="inline-block animate-[cf-word_500ms_var(--ease-out)_both]">
                {String(active + 1).padStart(2, "0")}
              </span>
            </div>
            <div className="mb-5 font-mono text-[13px] text-subtle">/ {String(STEPS.length).padStart(2, "0")}</div>
          </div>
          <div className="mt-6 hidden h-px w-full max-w-sm overflow-hidden bg-border lg:block" aria-hidden>
            <div className="h-full origin-left bg-accent transition-transform duration-500 ease-[var(--ease-out)]" style={{ transform: `scaleX(${(active + 1) / STEPS.length})` }} />
          </div>
        </div>

        <ol className="relative">
          {STEPS.map(({ icon: Icon, title, text, tag }, i) => (
            <li
              key={title}
              ref={(el) => {
                items.current[i] = el;
              }}
              data-index={i}
              className={cn(
                "group relative flex gap-5 border-t border-border py-9 transition-opacity duration-500 first:border-t-0 lg:py-14",
                active === i ? "lg:opacity-100" : "lg:opacity-40",
              )}
            >
              <span
                className={cn(
                  "grid size-12 shrink-0 place-items-center rounded-2xl border transition-[background-color,border-color,color] duration-300",
                  active === i ? "border-accent bg-accent text-on-accent" : "border-border bg-surface-2 text-accent",
                )}
              >
                <Icon className="size-5" />
              </span>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">
                  Step {String(i + 1).padStart(2, "0")} · {tag}
                </div>
                <h3 className="mt-2 font-display text-[24px] font-semibold leading-tight tracking-[-0.025em] md:text-[28px]">{title}</h3>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
