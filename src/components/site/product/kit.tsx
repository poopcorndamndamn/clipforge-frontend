import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CHAPTERS } from "./pages";
import { FadeIn, Line, RiseLines } from "./reveal";

// Building blocks for the product and use-case pages. Dark stage for heroes and specs, paper for the detail sections.

/** The clip's journey, with this page lit. Doubles as in-page product navigation. */
export function ChapterStrip({ current }: { current?: string }) {
  return (
    <nav aria-label="Product chapters" className="border-y border-border/70">
      <ol className="mx-auto flex max-w-[1400px] overflow-x-auto px-5 md:px-8">
        {CHAPTERS.map((c, i) => {
          const here = c.href === current;
          return (
            <li key={c.href} className="shrink-0">
              <Link
                href={c.href}
                aria-current={here ? "page" : undefined}
                className={cn("flex items-center gap-2.5 border-b-2 px-4 py-4 text-[13px] transition-colors first:pl-0", here ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground")}
              >
                <span className="timecode text-[11px] text-subtle">0{i + 1}</span>
                {c.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Page opener: label, a big title in masked lines, an intro, the actions, and the page's own live visual. */
export function PageHero({
  label,
  title,
  intro,
  visual,
  chapter,
  aside,
}: {
  label: string;
  title: string[];
  intro: ReactNode;
  visual: ReactNode;
  chapter?: string;
  aside?: ReactNode;
}) {
  return (
    <section data-header="dark" className="relative">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16">
        <div>
          <p className="label flex items-center gap-2 text-subtle">
            <span className="rec-dot" /> {label}
          </p>
          <RiseLines as="h1" className="display mt-5 text-[clamp(2.9rem,6.4vw,6.4rem)]">
            {title.map((l) => (
              <Line key={l}>{l}</Line>
            ))}
          </RiseLines>
          <div className="mt-7 max-w-lg text-pretty text-[16.5px] leading-relaxed text-muted">{intro}</div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild variant="primary" size="lg">
              <Link href="/register">
                Create an account <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/contact">Request a pilot</Link>
            </Button>
          </div>
          {aside}
        </div>
        <FadeIn delay={0.15}>{visual}</FadeIn>
      </div>
      {chapter !== undefined && <ChapterStrip current={chapter} />}
    </section>
  );
}

/** A paper section holding a run of Details. */
export function DetailSection({ title, intro, children }: { title: string[]; intro?: ReactNode; children: ReactNode }) {
  return (
    <section data-header="paper" className="paper relative">
      <div className="mx-auto max-w-[1400px] px-5 py-24 md:px-8 md:py-36">
        <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-end">
          <RiseLines as="h2" className="display text-[clamp(2.4rem,5.2vw,5rem)]">
            {title.map((l) => (
              <Line key={l}>{l}</Line>
            ))}
          </RiseLines>
          {intro && <p className="max-w-sm text-[15px] leading-relaxed text-muted md:justify-self-end">{intro}</p>}
        </div>
        <div className="mt-16 space-y-20 md:mt-24 md:space-y-32">{children}</div>
      </div>
    </section>
  );
}

/** One capability: words on one side, its picture on the other. Alternates sides with `flip`. */
export function Detail({ index, title, text, points, visual, flip }: { index: string; title: string; text: ReactNode; points?: string[]; visual: ReactNode; flip?: boolean }) {
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
      <FadeIn className={cn(flip && "lg:order-2")}>
        <span className="timecode inline-flex h-7 items-center rounded-full border border-border-strong px-3 text-[12px] text-muted">{index}</span>
        <h3 className="display-md mt-5 text-[clamp(1.9rem,3.2vw,3rem)]">{title}</h3>
        <div className="mt-4 max-w-lg text-[15.5px] leading-relaxed text-muted">{text}</div>
        {points && (
          <ul className="mt-6 divide-y divide-border border-y border-border">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-3 py-3 text-[14.5px]">
                <span aria-hidden className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-accent" />
                {p}
              </li>
            ))}
          </ul>
        )}
      </FadeIn>
      <FadeIn delay={0.1} className={cn(flip && "lg:order-1")}>
        {visual}
      </FadeIn>
    </div>
  );
}

/** A dark product-window frame for visuals that sit on paper. */
export function Window({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <div aria-hidden inert className={cn("ink overflow-hidden rounded-[22px] bg-background p-2 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)]", className)}>
      {label && (
        <div className="flex items-center justify-between px-3 py-2.5">
          <span className="label flex items-center gap-2 text-muted">
            <span className="rec-dot" /> {label}
          </span>
          <span className="label text-subtle">Example</span>
        </div>
      )}
      <div className="rounded-[16px] border border-border bg-surface p-5">{children}</div>
    </div>
  );
}

/** What it does, at a glance, and the honest edges of it. */
export function Specs({ title, items, limits }: { title: string; items: [string, string][]; limits: string[] }) {
  return (
    <section data-header="dark" className="relative">
      <div className="mx-auto grid max-w-[1400px] gap-14 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-20">
        <div>
          <p className="label text-subtle">In the app</p>
          <h2 className="display-md mt-4 text-[clamp(1.9rem,3.4vw,3.2rem)]">{title}</h2>
          <dl className="mt-10 grid gap-x-10 border-t border-border sm:grid-cols-2">
            {items.map(([k, v]) => (
              <div key={k} className="border-b border-border py-5">
                <dt className="text-[15px] font-medium">{k}</dt>
                <dd className="mt-1 text-[14px] leading-relaxed text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="lg:pt-[4.6rem]">
          <div className="rounded-[22px] border border-border bg-surface p-6">
            <p className="label text-subtle">What it won&apos;t do</p>
            <ul className="mt-4 space-y-3">
              {limits.map((l) => (
                <li key={l} className="flex gap-3 text-[14.5px] leading-relaxed text-muted">
                  <span aria-hidden className="mt-[0.6em] h-px w-3 shrink-0 bg-border-strong" />
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The next chapter, set huge: the page's way forward. */
export function NextChapter({ href, label, blurb }: { href: string; label: string; blurb: string }) {
  return (
    <section data-header="dark" className="relative border-t border-border/70">
      <Link href={href} className="group mx-auto block max-w-[1400px] px-5 py-20 md:px-8 md:py-28">
        <span className="label text-subtle">Next chapter</span>
        <span className="mt-4 flex items-end justify-between gap-6">
          <span className="display text-[clamp(3rem,10vw,9.5rem)] transition-colors duration-300 group-hover:text-accent">{label}</span>
          <ArrowUpRight className="mb-[1.2vw] size-[clamp(2.5rem,6vw,6rem)] shrink-0 transition-transform duration-500 ease-[var(--ease-out)] group-hover:-translate-y-2 group-hover:translate-x-2" strokeWidth={1.25} />
        </span>
        <span className="mt-3 block max-w-md text-[15px] text-muted">{blurb}</span>
      </Link>
    </section>
  );
}

/** Closing call to action, shared by every product and use-case page. */
export function CtaBand({ title = "Find the moments. Ship the clips." }: { title?: string }) {
  return (
    <section data-header="paper" className="paper relative">
      <div className="mx-auto flex max-w-[1400px] flex-col items-start justify-between gap-10 px-5 py-20 md:flex-row md:items-end md:px-8 md:py-28">
        <h2 className="display max-w-[12ch] text-[clamp(2.6rem,6vw,5.6rem)]">{title}</h2>
        <div className="flex flex-wrap gap-3">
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
    </section>
  );
}
