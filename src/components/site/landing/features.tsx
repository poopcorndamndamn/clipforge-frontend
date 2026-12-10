"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FEATURES } from "./content";
import { prefersReducedMotion, ScrollTrigger, useIsoLayoutEffect } from "./motion";

/** The five things it does, set enormous. The row crossing the middle of the screen is lit; the rest wait in the dark. */
export function Features() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState<number | null>(null); // null: everything lit (no JS, reduced motion)

  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !root.current) return;
    const rows = Array.from(root.current.querySelectorAll<HTMLElement>("[data-feature]"));
    setActive(0);
    const triggers = rows.map((el, i) => ScrollTrigger.create({ trigger: el, start: "top 55%", end: "bottom 55%", onToggle: (s) => s.isActive && setActive(i) }));
    return () => triggers.forEach((t) => t.kill());
  }, []);

  return (
    <section ref={root} id="features" data-header="dark" className="relative overflow-hidden">
      {/* haze: two dim lights, static */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_40%_at_85%_20%,rgb(255_59_31/0.10),transparent_70%),radial-gradient(50%_35%_at_10%_75%,rgb(255_255_255/0.05),transparent_70%)]" />
      <div className="relative mx-auto max-w-[1400px] px-5 py-28 md:px-8 md:py-40">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
          <p className="label pt-2 text-subtle">What it does</p>
          <h2 className="display-md max-w-[18ch] text-[clamp(1.9rem,3.4vw,3.2rem)] text-muted">
            Everything between the recording and the post. <span className="text-foreground">Nothing you have to babysit.</span>
          </h2>
        </div>

        <ol className="mt-16 md:mt-24">
          {FEATURES.map((f, i) => {
            const lit = active === null || active === i;
            return (
              <li key={f.word} data-feature className="grid gap-4 border-t border-border/70 py-8 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:items-center md:gap-12 md:py-6">
                <h3 className={cn("display text-[clamp(3.4rem,11vw,11rem)] uppercase transition-colors duration-500", lit ? "text-foreground" : "text-foreground/[0.38]")}>
                  {f.word}
                </h3>
                <div>
                  <p className="text-[17px] font-medium tracking-[-0.01em]">{f.title}</p>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{f.text}</p>
                  <ul className="mt-4 flex flex-wrap gap-1.5">
                    {f.specs.map((s) => (
                      <li key={s} className="label rounded-full border border-border-strong px-2.5 py-1 text-[10px] text-muted">
                        {s}
                      </li>
                    ))}
                  </ul>
                  <Link href={f.href} className="group mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium underline decoration-border-strong underline-offset-[6px] transition-colors hover:decoration-accent">
                    More on {f.word.toLowerCase()}
                    <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
