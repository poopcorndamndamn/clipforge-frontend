import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ChromeMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ClipCard } from "./clip-card";
import { PauseOffscreen } from "./marquee";
import { CLIPS, FAQ } from "./content";

export function Faq() {
  return (
    <section id="faq" data-header="dark" className="relative">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-28 md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] md:px-8 md:py-40">
        <div>
          <p className="label text-subtle">FAQ</p>
          <h2 className="display mt-4 text-[clamp(2.6rem,5.4vw,5rem)]">Straight answers</h2>
        </div>
        <div className="border-t border-border">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group border-b border-border [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-[clamp(1.05rem,1.6vw,1.35rem)] font-medium tracking-[-0.01em] transition-colors hover:text-foreground/80">
                {q}
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-border-strong text-lg transition-[transform,background,color] duration-300 ease-[var(--ease-out)] group-open:rotate-45 group-open:border-accent group-open:bg-accent group-open:text-on-accent">
                  +
                </span>
              </summary>
              <p className="-mt-1 max-w-2xl pb-7 text-[15px] leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

const RING = CLIPS;

/** The close: a reel of clips turning slowly around the line that matters. The ring stops under reduced motion. */
export function Finale() {
  return (
    <section data-header="dark" className="finale-vars relative overflow-hidden border-t border-border/60">
      <div className="relative mx-auto grid min-h-[min(100svh,980px)] place-items-center px-5 py-24">
        <div aria-hidden inert className="pointer-events-none absolute left-1/2 top-1/2 size-0">
          <PauseOffscreen className="[animation:ring-spin_90s_linear_infinite] motion-reduce:[animation:none]">
            {RING.map((c, i) => {
              const a = (i / RING.length) * 360;
              return (
                <div key={c.caption} className="absolute left-0 top-0" style={{ transform: `rotate(${a}deg) translateY(calc(var(--ring-r) * -1)) ` }}>
                  <ClipCard clip={c} compact className="w-[var(--ring-card)] -translate-x-1/2 -translate-y-1/2 opacity-90" />
                </div>
              );
            })}
          </PauseOffscreen>
        </div>
        <div className="relative rounded-full bg-[radial-gradient(closest-side,var(--bg)_62%,transparent)] px-6 py-16 text-center md:px-16">
          <ChromeMark size={190} className="mx-auto -mb-4" />
          <h2 className="display mx-auto max-w-[7.5ch] text-[clamp(2.4rem,5vw,4.8rem)]">Find the moments. Ship the clips.</h2>
          <p className="mx-auto mt-6 max-w-[30ch] text-[15px] leading-relaxed text-muted">Create an account and clip your first recording, or tell us what you want to clip.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="primary" size="lg">
              <Link href="/register">
                Create an account <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/contact">Request a pilot</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
