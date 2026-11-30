"use client";

import { AppShell } from "@/components/app/app-shell";
import { PageSkeleton } from "@/components/app/page-bits";
import { PasteImport } from "@/components/app/paste-import";
import { LocalWorkProvider } from "@/lib/local/work";
import { SessionProvider } from "@/lib/session";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider
      fallback={
        <div className="mx-auto max-w-5xl p-8" aria-busy>
          <PageSkeleton />
        </div>
      }
    >
      <LocalWorkProvider>
        <PasteImport />
        <AppShell>{children}</AppShell>
      </LocalWorkProvider>
    </SessionProvider>
  );
}
