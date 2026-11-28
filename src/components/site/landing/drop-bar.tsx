"use client";

import { ArrowRight, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The "drop your recording" bar. Uploads need a workspace and a rights declaration first, so the bar is an
 * honest door: the button creates a workspace, and a file dropped on it takes you to sign-up too (the
 * browser can't carry the file across, so the hint says so instead of pretending to upload).
 */
export function DropBar({
  compact,
  className,
  id,
}: {
  compact?: boolean;
  className?: string;
  id?: string;
}) {
  const router = useRouter();
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    router.push("/register");
  };

  return (
    <div
      id={id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      data-over={over}
      className={cn(
        "group flex w-full flex-col items-stretch gap-2 rounded-[26px] border bg-surface p-2 sm:flex-row sm:items-center sm:gap-3 sm:rounded-full sm:p-1.5 sm:pl-5 shadow-[0_20px_60px_-24px_rgb(46_91_255/0.5),0_1px_0_0_rgb(255_255_255/0.05)_inset] transition-[border-color,box-shadow] duration-200",
        over
          ? "border-accent shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_20%,transparent)]"
          : "border-border-strong",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 items-center justify-center gap-3 px-3 pt-1.5 sm:justify-start sm:px-0 sm:pt-0">
        <Upload
          className={cn(
            "size-[18px] shrink-0 transition-colors duration-200",
            over ? "text-accent" : "text-subtle",
          )}
          aria-hidden
        />
        <span className="min-w-0 truncate text-left text-[14px] text-muted sm:text-[15px]">
          {over ? (
            <span className="text-accent">
              Drop it. We'll set up your workspace first.
            </span>
          ) : (
            <>
              <span className="sm:hidden">
                {compact
                  ? "Drop a recording, up to 60 min"
                  : "Authorised recordings, up to 60 min"}
              </span>
              <span className="hidden sm:inline">
                Drop an authorised recording, up to 60 min
              </span>
            </>
          )}
        </span>
      </span>
      <Button
        asChild
        variant="primary"
        size="lg"
        className="group/btn h-11 w-full rounded-full px-5 sm:w-auto"
      >
        <Link href="/register">
          Create a workspace
          <ArrowRight
            className="transition-transform duration-200 ease-[var(--ease-out)] group-hover/btn:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </Button>
    </div>
  );
}

/**
 * Persistent bar: slides up once the hero's bar has scrolled away, and steps aside when the final
 * call to action is on screen (so there are never two identical bars in view). Hidden bars are inert.
 */
export function StickyDropBar({
  watch,
  until,
}: {
  watch: string;
  until: string;
}) {
  const [heroGone, setHeroGone] = useState(false);
  const [endInView, setEndInView] = useState(false);

  // Position-based (not IntersectionObserver) so jumps, anchor links and the opening mobile menu are
  // handled: the bar is shown only while the hero's bar is above the viewport and the final CTA isn't in it.
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const a = document.getElementById(watch)?.getBoundingClientRect();
      const b = document.getElementById(until)?.getBoundingClientRect();
      setHeroGone(Boolean(a && a.bottom < 0));
      setEndInView(Boolean(b && b.top < window.innerHeight * 0.9));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [watch, until]);

  const shown = heroGone && !endInView;
  return (
    <div
      inert={!shown}
      aria-hidden={!shown}
      className={cn(
        "fixed inset-x-3 bottom-3 z-40 mx-auto max-w-[620px] sm:bottom-5",
        "transition-[transform,opacity] duration-300 ease-[var(--ease-out)]",
        shown
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-[140%] opacity-0",
      )}
    >
      <DropBar compact />
    </div>
  );
}
