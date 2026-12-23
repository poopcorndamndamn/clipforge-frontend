"use client";

import "@fontsource-variable/inter-tight";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import "./globals.css";

/** Last resort: replaces the whole root layout, so it brings its own <html> and <body>, its own fonts, and uses nothing from the providers. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <div className="grid min-h-screen place-items-center px-6 text-center">
          <div className="max-w-md space-y-4" role="alert">
            <p className="label text-subtle">Dropped frame</p>
            <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)]">Hilitr hit a problem</h1>
            <p className="text-muted">Changes already saved to your account are safe. An analysis or render running on this device may have stopped: reload, then restart it if it did.</p>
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
      </body>
    </html>
  );
}
