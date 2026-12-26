"use client";

import { AppShell } from "@/components/app/app-shell";
import { PageSkeleton } from "@/components/app/page-bits";
import { PasteImport } from "@/components/app/paste-import";
import { LocalWorkProvider } from "@/lib/local/work";
import { SessionProvider } from "@/lib/session";

/** Everything the signed-in app needs around a page: the session, on-device work, paste-to-import and the shell. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider
      fallback={
        <div className="mx-auto max-w-5xl p-8" aria-busy>
          <PageSkeleton />
        </div>
      }
    >
      <LocalWorkProvider>
        <AppShell>
          {/* Inside the shell so the upload window it may open can ask for confirmation. */}
          <PasteImport />
          {children}
        </AppShell>
      </LocalWorkProvider>
    </SessionProvider>
  );
}
