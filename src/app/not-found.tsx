import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grain relative grid min-h-screen place-items-center overflow-hidden px-6 text-center">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 grid place-items-center">
        <span className="display-xl select-none text-[clamp(160px,34vw,460px)] font-bold text-transparent [-webkit-text-stroke:1px_var(--border-strong)]">404</span>
      </div>
      <div className="max-w-md space-y-5">
        <Link href="/" className="inline-flex" aria-label="CLIPFORGE home">
          <Wordmark />
        </Link>
        <p className="eyebrow text-accent">00:00:00:00 · Missing frame</p>
        <h1 className="font-display text-[40px] font-semibold leading-[1.02] tracking-[-0.04em]">We can&apos;t find that page</h1>
        <p className="text-muted">The link may be mistyped, or the item may have been deleted or moved.</p>
        <div className="flex justify-center gap-3 pt-2">
          <Button asChild variant="primary" size="lg">
            <Link href="/dashboard">Open the app</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
