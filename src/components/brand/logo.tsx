import { cn } from "@/lib/utils";

/**
 * CLIPFORGE mark: an in-point and an out-point bracket with a blood-red playhead between them.
 * One source of truth for the site header, footer, auth screens and the app sidebar.
 */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={cn("shrink-0", className)} aria-hidden>
      <rect x="0.5" y="0.5" width="31" height="31" rx="9" fill="#0d0d11" stroke="#31313b" />
      <path d="M11.5 8.5H8.5v15h3" fill="none" stroke="#efece6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20.5 8.5h3v15h-3" fill="none" stroke="#efece6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="15" y="6" width="2" height="20" rx="1" fill="#e0132f" />
      <circle cx="16" cy="6.5" r="2.1" fill="#e0132f" />
    </svg>
  );
}

/** Wordmark: Bodoni Moda caps, widely tracked, with an italic FORGE. */
export function Wordmark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Logo size={size} />
      <span className="font-poster text-[16px] font-semibold uppercase leading-none tracking-[0.2em]">
        Clip<span className="font-normal italic tracking-[0.14em]">forge</span>
      </span>
    </span>
  );
}
