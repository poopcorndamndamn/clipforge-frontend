"use client";

import { AppShell } from "@/components/app/app-shell";
import { PageSkeleton } from "@/components/app/page-bits";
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
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
