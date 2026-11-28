"use client";

import { RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div className="max-w-md space-y-4" role="alert">
        <p className="eyebrow flex items-center justify-center gap-2 text-danger">
          <span className="cf-tally size-1.5 rounded-full bg-danger" aria-hidden />
          Playback stopped
        </p>
        <h1 className="font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.035em]">Something went wrong</h1>
        <p className="text-muted">The page hit an unexpected problem. Your work is saved on the server. Try again, and if it keeps happening, reload the page.</p>
        {error.digest && <p className="font-mono text-xs text-subtle">Reference: {error.digest}</p>}
        <Button variant="primary" size="lg" onClick={reset}>
          <RefreshCw /> Try again
        </Button>
      </div>
    </div>
  );
}
