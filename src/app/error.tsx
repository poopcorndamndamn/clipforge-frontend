"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div className="max-w-md space-y-4" role="alert">
        <p className="label text-subtle">Dropped frame</p>
        <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)]">Something went wrong</h1>
        <p className="text-muted">Changes already saved to your account are safe. A video or render running on this device may have stopped: open it again and restart it if it did.</p>
        {error.digest && <p className="font-mono text-xs text-subtle">Reference: {error.digest}</p>}
        <div className="flex flex-col items-center gap-3">
          <Button variant="primary" size="lg" onClick={reset}>
            Try again
          </Button>
          <button type="button" onClick={() => window.location.reload()} className="rounded text-sm text-muted underline underline-offset-4 hover:text-foreground">
            Reload the page
          </button>
        </div>
      </div>
    </div>
  );
}
