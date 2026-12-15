import Link from "next/link";
import { ChromeMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

/** A missing frame: the page between two cuts that isn't there. */
export default function NotFound() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-6">
      <div aria-hidden inert className="display pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 select-none text-center text-[clamp(10rem,38vw,34rem)] leading-none text-foreground/[0.05]">
        404
      </div>
      <div className="relative max-w-lg text-center">
        <ChromeMark size={200} className="mx-auto -mb-6" />
        <p className="label mt-2 text-subtle">Missing frame · 404</p>
        <h1 className="display mt-4 text-[clamp(2.6rem,6vw,4.6rem)]">We can&apos;t find that page</h1>
        <p className="mx-auto mt-5 max-w-sm text-[15px] leading-relaxed text-muted">The link may be mistyped, or the item may have been deleted or moved.</p>
        <div className="mt-8 flex justify-center gap-3">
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
