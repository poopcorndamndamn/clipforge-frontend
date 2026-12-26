import Link from "next/link";
import type { ReactNode } from "react";
import { ChromeMark, Wordmark } from "@/components/brand/logo";
import { ClipCard } from "@/components/site/landing/clip-card";
import { CLIPS } from "@/components/site/landing/content";

const POINTS = ["Runs on your own GPU and CPU, so your video stays on your computer", "No charges, no card, no watermark", "Nothing is posted for you: you download, you decide"];

/** Sign-in and sign-up: the left half is the landing page's assembled grid of clips, at rest. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,560px)]">
      <aside className="relative hidden overflow-hidden border-r border-border lg:block">
        {/* the grid of clips, tilted the way the hero leaves it */}
        <div aria-hidden className="absolute inset-0 [perspective:1400px]">
          <div className="absolute left-[58%] top-1/2 [transform-style:preserve-3d] [transform:rotateX(54deg)_rotateZ(-34deg)_scale(1.05)]">
            {CLIPS.map((c, i) => {
              const col = i % 4;
              const row = Math.floor(i / 4);
              return (
                <div key={c.caption} className="absolute w-[150px]" style={{ transform: `translate(calc(${(col - 1.5) * 1.14} * 150px - 75px), calc(${(row - 1.5) * 1.9} * 150px - 133px))` }}>
                  <ClipCard clip={c} />
                </div>
              );
            })}
          </div>
        </div>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,var(--bg)_6%,rgb(10_10_10/0.55)_40%,rgb(10_10_10/0.55)_62%,var(--bg)_94%)]" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Link href="/" aria-label="Hilitr home" className="self-start">
            <Wordmark size={24} />
          </Link>
          <div className="max-w-lg">
            <ChromeMark size={150} className="-ml-4 -mb-2" />
            <p className="display text-[clamp(2.8rem,4.6vw,4.6rem)]">
              An hour in. <span className="text-muted">Only the good parts out.</span>
            </p>
            <ul className="mt-8 space-y-2.5">
              {POINTS.map((p) => (
                <li key={p} className="flex items-center gap-3 text-[14px] text-muted">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <main className="flex min-h-screen flex-col bg-surface px-6 py-8 sm:px-10">
        <Link href="/" aria-label="Hilitr home" className="self-start lg:hidden">
          <Wordmark size={22} />
        </Link>
        <div className="m-auto w-full max-w-sm py-10">
          <div className="mb-8 space-y-2">
            <p className="label flex items-center gap-2 text-subtle">
              <span className="rec-dot" /> Hilitr
            </p>
            <h1 className="display-md text-[clamp(2.1rem,3vw,2.6rem)]">{title}</h1>
            <p className="text-[14px] text-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
