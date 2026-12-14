import { cn } from "@/lib/utils";

/** The mark: a viewfinder's four corners around a REC dot. Frame the moment, then cut it. Uses currentColor for the corners. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
      <path d="M4 11V4h7M21 4h7v7M28 21v7h-7M11 28H4v-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
      <circle cx="16" cy="16" r="3.6" fill="#ff3b1f" />
    </svg>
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
