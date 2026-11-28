import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div className="max-w-md space-y-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent-strong">404</p>
        <h1 className="text-3xl font-semibold tracking-tight">We can't find that page</h1>
        <p className="text-muted">The link may be mistyped, or the item may have been deleted or moved.</p>
        <div className="flex justify-center gap-3 pt-2">
          <Button asChild variant="primary">
            <Link href="/dashboard">Open the app</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
