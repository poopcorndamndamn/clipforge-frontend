"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** A crash inside an app page: the sidebar and top bar stay, only the page area is replaced. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto mt-10 flex max-w-2xl flex-col items-center rounded-2xl border border-danger/25 bg-danger/5 px-6 py-12 text-center">
      <AlertTriangle className="mb-3 size-6 text-danger" aria-hidden />
      <h1 className="text-[17px] font-medium">Something went wrong on this page</h1>
      <p className="mt-1 max-w-md text-[13px] text-muted">Changes already saved to your account are safe. A video or render running on this device may have stopped: open it again and restart it if it did.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-subtle">Reference: {error.digest}</p>}
      <div className="mt-4 flex flex-col items-center gap-3">
        <Button variant="secondary" size="sm" onClick={reset}>
          Try again
        </Button>
        <button type="button" onClick={() => window.location.reload()} className="rounded text-[13px] text-muted underline underline-offset-4 hover:text-foreground">
          Reload
        </button>
      </div>
    </div>
  );
}
