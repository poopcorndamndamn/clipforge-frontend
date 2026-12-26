"use client";

import { useRef } from "react";
import { gsap, prefersReducedMotion, useIsoLayoutEffect } from "./motion";

const TEXT =
  "Nobody has an afternoon to scrub through an hour of footage for forty good seconds. Hilitr reads the whole recording on your own computer, word by word, finds where it comes alive, and cuts it into clips built for the feed: captioned, framed on whoever is talking, ready to post.";
const LIT = new Set(["forty", "good", "seconds.", "own", "computer,"]);

/** The idea, read at the pace you scroll. Screen readers get the sentence whole; the split words are decorative. */
export function Statement() {
  const root = useRef<HTMLElement>(null);
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !root.current) return;
    const ctx = gsap.context(() => {
      // words wait in a grey that still clears 4.5:1 at every size, then take their own colour as you read
      gsap.fromTo(
        "[data-word]",
        { color: "#7d7c78" },
        {
          color: (_: number, el: HTMLElement) => getComputedStyle(el).getPropertyValue("--word-color").trim() || "#f2f1ed",
          stagger: 0.08,
          ease: "none",
          scrollTrigger: { trigger: "[data-words]", start: "top 78%", end: "bottom 50%", scrub: true },
        },
      );
      gsap.fromTo("[data-head] > span > span", { yPercent: 125 }, { yPercent: 0, duration: 1, stagger: 0.08, ease: "expo.out", scrollTrigger: { trigger: "[data-head]", start: "top 85%" } });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} data-header="dark" className="relative border-t border-border/60">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-28 md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] md:px-8 md:py-44">
        <p className="label pt-3 text-subtle">
          <span className="rec-dot mr-2 align-middle" /> The idea
        </p>
        <div>
          <h2 data-head className="display text-[clamp(2.7rem,6.6vw,6.6rem)]">
            <span className="block overflow-hidden pb-[0.2em] -mb-[0.15em]">
              <span className="block">An hour in.</span>
            </span>
            <span className="block overflow-hidden pb-[0.2em] -mb-[0.15em]">
              <span className="block text-muted">Only the good parts out.</span>
            </span>
          </h2>
          <p className="mt-14 max-w-[34ch] text-[clamp(1.35rem,2.5vw,2.35rem)] font-medium leading-[1.22] tracking-[-0.02em] [font-family:var(--font-display)] md:mt-20">
            <span className="sr-only">{TEXT}</span>
            <span aria-hidden data-words>
              {TEXT.split(" ").map((w, i) => (
                <span key={i} data-word className={LIT.has(w) ? "text-accent [--word-color:var(--accent)]" : "[--word-color:var(--fg)]"}>
                  {w}{" "}
                </span>
              ))}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
