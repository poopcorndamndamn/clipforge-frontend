import { cn } from "@/lib/utils";

/**
 * CLIPFORGE mark: an in-point and an out-point bracket with the signal-lime playhead between them.
 * One source of truth for the site header, footer, auth screens and the app sidebar.
 */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={cn("shrink-0", className)} aria-hidden>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="#121210" stroke="#3b3a33" />
      <path d="M11 9H8.5v14H11" fill="none" stroke="#f2efe8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 9h2.5v14H21" fill="none" stroke="#f2efe8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="14.6" y="6.5" width="2.8" height="19" rx="1.4" fill="#d4ff3a" />
    </svg>
  );
}

export function Wordmark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Logo size={size} />
      <span className="font-display text-[16px] font-semibold tracking-[-0.02em]">
        CLIP<span className="text-accent">FORGE</span>
      </span>
    </span>
  );
}
