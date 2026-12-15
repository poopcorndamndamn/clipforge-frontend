"use client";

import { useEffect } from "react";
import { ChromeMark } from "@/components/brand/logo";

/**
 * The opening slate: the chrome mark comes up while an hour of footage counts in, then the frame lifts. CSS-only, gone after about 1.3 s.
 * It plays on every full load of the home page. The root layout's head script hides it when the home page is reached by
 * clicking around the site after another page was loaded; this effect hides it for in-app returns once it has played.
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
      <ChromeMark size={340} className="slate-mark -mb-6 w-[min(340px,66vw)]" />
      <div className="label mt-2 text-subtle">Long video in · Short clips out</div>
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
