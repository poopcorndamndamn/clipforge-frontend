"use client";

import { Ban, Check, Download, FileVideo, RotateCcw, Send, ShieldCheck, ShieldOff, Stamp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { gsap, prefersReducedMotion } from "./motion";

/*
 * Interactive explanation of the product's core promise. A clip passes four server-side gates; the visitor
 * can revoke the licence and watch every gate close, exactly as described on the security page
 * (assets suspended, dependent exports invalidated, queued work cancelled, delivered packages flagged).
 */
const GATES = [
  { icon: FileVideo, name: "Render", check: "Scope, territory and clip length checked before and after FFmpeg renders" },
  { icon: Stamp, name: "Approve", check: "A rights manager approves against a fresh rights check" },
  { icon: Download, name: "Download", check: "Every download and stream re-checks the licence" },
  { icon: Send, name: "Distribute", check: "Territory re-checked and a human confirms delivery" },
];

const CONSEQUENCES = ["Source asset suspended", "Dependent exports invalidated", "Queued work cancelled", "Delivered packages flagged for takedown"];

export function RightsGate() {
  const [revoked, setRevoked] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 70%", once: true } });
      tl.fromTo("[data-gate]", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: "expo.out", stagger: 0.1, clearProps: "transform,opacity,visibility" })
        .fromTo("[data-rail]", { scaleX: 0, transformOrigin: "left center" }, { scaleX: 1, duration: 1.2, ease: "power3.inOut", clearProps: "transform" }, 0.1)
        .fromTo("[data-token]", { left: "12%" }, { left: "100%", duration: 1.4, ease: "power3.inOut", clearProps: "left" }, 0.2);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section className="relative border-t border-border">
      <div className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-36">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:items-end">
          <div>
            <p className="eyebrow text-accent">The rights gate</p>
            <h2 className="mt-5">
              <span className="font-poster block text-[clamp(56px,8.4vw,132px)]">Rights enforced,</span>
              <span className="font-serif-i mt-2 block text-[clamp(34px,4.8vw,76px)] leading-none text-blood">not just recorded.</span>
            </h2>
          </div>
          <p className="max-w-lg text-[15.5px] leading-relaxed text-muted lg:justify-self-end">
            Every clip has to pass the same server-side checks at four moments in its life. Try it: revoke the licence and see what happens to everything that depended on it.
          </p>
        </div>

        <div ref={root} className={cn("relative mt-16 rounded-[28px] border p-5 transition-colors duration-500 md:p-8", revoked ? "border-danger/30 bg-danger/[0.03]" : "border-border-strong bg-surface shadow-[0_40px_120px_-50px_rgb(46_91_255/0.5)]")}>
          <div className="flex flex-wrap items-center gap-3 border-b border-border pb-5">
            <span className={cn("grid size-9 place-items-center rounded-lg transition-colors duration-300", revoked ? "bg-danger/15 text-danger" : "bg-success/15 text-success")}>
              {revoked ? <ShieldOff className="size-[18px]" /> : <ShieldCheck className="size-[18px]" />}
            </span>
            <div className="min-w-0">
              <div className="font-mono text-[11px] text-subtle">Example licence · non-exclusive · worldwide · social short-form</div>
              <div className="text-[14px] font-medium" aria-live="polite">
                {revoked ? "Licence revoked. Access closed everywhere." : "Licence active. Clip cleared at every gate."}
              </div>
            </div>
            <Button variant={revoked ? "secondary" : "danger"} size="lg" className="ml-auto rounded-full" aria-pressed={revoked} onClick={() => setRevoked((r) => !r)}>
              {revoked ? (
                <>
                  <RotateCcw /> Restore licence
                </>
              ) : (
                <>
                  <Ban /> Revoke licence
                </>
              )}
            </Button>
          </div>

          {/* the rail with the clip token travelling along it */}
          <div className="relative mt-8 hidden md:block" aria-hidden>
            <div className="h-px w-full bg-border" />
            <div data-rail className={cn("absolute inset-x-0 top-0 h-px transition-colors duration-500", revoked ? "bg-danger/60" : "bg-accent")} />
            <div
              data-token
              className={cn(
                "absolute -top-[9px] left-[100%] -translate-x-full whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium transition-colors duration-300",
                revoked ? "border-danger/40 bg-background text-danger line-through" : "border-accent bg-accent text-on-accent",
              )}
            >
              CLIP 02 · 0:41
            </div>
          </div>

          <ol className="mt-6 grid gap-3 sm:grid-cols-2 md:mt-10 lg:grid-cols-4">
            {GATES.map(({ icon: Icon, name, check }, i) => (
              <li
                key={name}
                data-gate
                className={cn(
                  "relative rounded-3xl border p-5 transition-[border-color,background-color] duration-300",
                  revoked ? "border-danger/25 bg-danger/[0.05]" : "border-border bg-surface-2/70",
                )}
                style={{ transitionDelay: `${i * 70}ms` }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-subtle">GATE 0{i + 1}</span>
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full transition-[background-color,color,transform] duration-300 ease-[var(--ease-out)]",
                      revoked ? "rotate-90 bg-danger/15 text-danger" : "bg-success/15 text-success",
                    )}
                    style={{ transitionDelay: `${i * 70}ms` }}
                    aria-hidden
                  >
                    {revoked ? <Ban className="size-3.5" /> : <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </div>
                <Icon className={cn("mt-6 size-5 transition-colors duration-300", revoked ? "text-danger" : "text-accent")} aria-hidden />
                <h3 className="font-poster mt-4 text-[34px] leading-none">{name}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{check}</p>
                <span className="sr-only">{revoked ? "Blocked" : "Passed"}</span>
              </li>
            ))}
          </ol>

          <div className={cn("grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out)]", revoked ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
            <div className="overflow-hidden">
              <div className="mt-6 rounded-2xl border border-danger/25 bg-background/60 p-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-danger">In one transaction</div>
                <ul className="mt-3 grid gap-2 text-[14px] sm:grid-cols-2">
                  {CONSEQUENCES.map((c, i) => (
                    <li key={c} className={cn("flex items-center gap-2.5 transition-[opacity,transform] duration-300 ease-[var(--ease-out)]", revoked ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0")} style={{ transitionDelay: revoked ? `${200 + i * 70}ms` : "0ms" }}>
                      <span className="size-1.5 shrink-0 rounded-full bg-danger" aria-hidden />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
