import { cn } from "@/lib/utils";
import chrome from "../../../public/brand/hilitr-chrome.webp";

/**
 * The small flat mark: a tall four-point star plus one lit spark. Chunky on purpose: the long thin needle of the
 * chrome render turned to a scruffy sliver at 24 px.
 * The star uses currentColor; the spark is the only warm element, so it is the first thing the eye lands on
 * (--logo-lit: marker yellow on dark, a deeper amber on the light theme).
 * The chrome 3D render (needle + open ring) is for large surfaces only. It cannot survive below ~48 px,
 * so every UI size uses this mark. Source and exports: brand/hilitr-chrome/kit.
 */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
      <path
        d="M48.96 8.49 Q40.18 53.70 12.29 53.82 Q39.18 60.83 36.43 97.61 Q43.93 61.50 71.71 62.18 Q44.93 54.37 48.96 8.49 Z"
        fill="currentColor"
      />
      <path
        d="M81.51 6.18 Q78.16 22.25 67.12 22.33 Q77.71 25.45 76.49 41.82 Q79.84 25.75 90.88 25.67 Q80.29 22.55 81.51 6.18 Z"
        fill="var(--logo-lit, #ffe53b)"
      />
    </svg>
  );
}

/**
 * The chrome render of the mark (needle star, open ring, one lit spark) with a transparent background.
 * Dark surfaces only: the chrome's dark reflections go see-through on a light background. Large sizes only (>= 120 px).
 */
export function ChromeMark({ size = 320, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed decorative render; next/image adds nothing here
    <img src={chrome.src} alt="" width={size} height={size} draggable={false} className={cn("pointer-events-none select-none", className)} />
  );
}

/** Wordmark: the mark plus Hilitr set in the display face. */
export function Wordmark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Logo size={size} />
      <span className="font-[family-name:var(--font-display)] text-[18px] font-bold tracking-[-0.01em]">Hilitr</span>
    </span>
  );
}
