"use client";

import { useEffect } from "react";
import { Logo } from "@/components/brand/logo";

/**
 * The opening slate: an hour of footage counted in, then the frame lifts. CSS-only, gone after about 1.3 s.
 * The root layout's head script hides it on later page loads in the same tab; this effect hides it for in-app visits
 * back to the home page once it has played.
 */
export function Slate() {
  useEffect(() => {
    const t = window.setTimeout(() => {
      document.documentElement.dataset.intro = "seen";
    }, 1400);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div aria-hidden inert className="slate pointer-events-none fixed inset-0 z-[90] flex flex-col items-center justify-center bg-background">
      <div className="relative grid size-28 place-items-center">
        <Logo size={64} className="text-foreground" />
      </div>
      <div className="label mt-6 text-subtle">Record · Cut · Ship</div>
      <div className="absolute inset-x-0 bottom-10 mx-auto flex w-[min(320px,70vw)] items-center gap-4">
        <div className="h-px flex-1 overflow-hidden bg-border-strong">
          <div className="slate-bar h-full bg-accent" />
        </div>
        <span className="label tabular text-foreground">
          <span className="slate-count" /> min
        </span>
      </div>
    </div>
  );
}
