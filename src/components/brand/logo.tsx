import { cn } from "@/lib/utils";

/** The mark: a frame cut on the diagonal. The lower-right half is the clip that came out of it. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className={cn("shrink-0", className)}>
      <rect x="1.5" y="1.5" width="29" height="29" rx="4" fill="#101013" stroke="#3b3b47" />
      <path d="M8 24 24 8" stroke="#efece6" strokeWidth="2" strokeLinecap="square" />
      <path d="M26 12.5V26H12.5Z" fill="#ff5b2e" />
    </svg>
  );
}
