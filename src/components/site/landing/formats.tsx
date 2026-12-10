"use client";

import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FORMATS } from "./content";
import { gsap, prefersReducedMotion, ScrollTrigger, useIsoLayoutEffect } from "./motion";

/** One recording, four shapes. Scrolling walks the list (choosing one works too); the frame re-cuts itself to fit. */
export function Formats() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const f = FORMATS[active];
  const ratio = f.w / f.h;

  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !root.current) return;
    const el = root.current;
    // scroll-driven only where the section is sticky (lg and up); matchMedia sets up and reverts per breakpoint
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      el.style.height = "300svh";
      ScrollTrigger.create({
        trigger: el,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (s) => setActive(Math.min(FORMATS.length - 1, Math.floor(s.progress * FORMATS.length))),
      });
      gsap.fromTo("[data-formats-head]", { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 75%" } });
      return () => {
        el.style.height = "";
      };
    }, el);
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} id="formats" data-header="paper" className="paper relative border-t border-border">
      <div className="lg:sticky lg:top-0 lg:flex lg:h-svh lg:items-center">
        <div className="mx-auto grid w-full max-w-[1400px] gap-12 px-5 py-24 md:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:py-0">
          <div>
            <div data-formats-head>
              <p className="label text-subtle">Formats</p>
              <h2 className="display-md mt-3 text-[clamp(1.8rem,2.6vw,2.6rem)]">One recording. Four shapes.</h2>
            </div>
            <ul className="mt-10 space-y-1" role="list">
              {FORMATS.map((x, i) => (
                <li key={x.ratio}>
                  <button
                    type="button"
                    aria-pressed={active === i}
                    onClick={() => setActive(i)}
                    className={cn(
                      "group flex w-full items-center gap-4 rounded-md text-left transition-colors duration-300",
                      active === i ? "text-foreground" : "text-foreground/[0.47] hover:text-foreground/75",
                    )}
                  >
                    <ArrowRight
                      aria-hidden
                      className={cn("size-[clamp(1.6rem,4vw,3.6rem)] shrink-0 transition-[transform,opacity] duration-500 ease-[var(--ease-out)]", active === i ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0")}
                      strokeWidth={1.75}
                    />
                    <span className="display text-[clamp(2.6rem,6.4vw,6.2rem)] leading-[1]">{x.name}</span>
                    <span className="timecode ml-auto self-start pt-[0.6em] text-[13px] text-subtle">{x.ratio}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-8 min-h-[3em] max-w-md text-[15px] leading-relaxed text-muted" aria-live="polite">
              {f.text}
            </p>
          </div>

          {/* the frame re-cuts to the chosen shape inside a fixed box */}
          <div aria-hidden inert className="relative mx-auto grid aspect-square w-full max-w-[min(560px,80vw)] place-items-center lg:max-w-[560px]">
            <div className="absolute inset-0 rounded-[28px] border border-dashed border-border-strong" />
            <div
              className="grain relative overflow-hidden rounded-[18px] bg-[var(--plate-ink)] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] transition-[width,height] duration-700 ease-[var(--ease-in-out)] [container-type:size]"
              style={{ width: ratio >= 1 ? "92%" : `${92 * ratio}%`, height: ratio >= 1 ? `${92 / ratio}%` : "92%" }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(90%_70%_at_80%_10%,rgb(255_59_31/0.45),transparent_60%),radial-gradient(70%_60%_at_10%_100%,rgb(36_72_255/0.35),transparent_60%)]" />
              {/* safe-area guides */}
              <div className="absolute inset-[8%] rounded-[10px] border border-white/15" />
              <div className="absolute left-[8%] top-[8%] flex items-center gap-2">
                <span className="inline-block size-2 rounded-full bg-[#ff3b1f]" />
                <span className="timecode text-[11px] text-white/70">{f.ratio}</span>
              </div>
              <div className="absolute inset-x-[8%] bottom-[12%] text-center">
                <p className="caption-type text-[clamp(14px,7cqmin,40px)] text-[#f2f1ed]">
                  The first <span className="rounded-[0.12em] bg-[#ff3b1f] px-[0.12em] text-[#0b0b0b]">three seconds</span> decide everything
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
