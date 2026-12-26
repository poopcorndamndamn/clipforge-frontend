"use client";

import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/ui/controls";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "../auth-shell";

type Outcome = { token: string; ok: true } | { token: string; ok: false; message: string };

function Verify() {
  const token = useSearchParams().get("token");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // The token works once. React StrictMode runs effects twice in development, so remember which token was already sent.
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!token || sent.current === token) return;
    sent.current = token;
    api
      .post("/auth/verify-email", { token })
      .then(() => setOutcome({ token, ok: true }))
      .catch((e: unknown) => setOutcome({ token, ok: false, message: errorMessage(e) }));
  }, [token]);

  const state: "working" | "ok" | "error" = !token ? "error" : outcome?.token !== token ? "working" : outcome.ok ? "ok" : "error";
  const message = !token ? "This link is missing its token." : outcome && outcome.token === token && !outcome.ok ? outcome.message : "";

  return (
    <AuthShell title="Email confirmation" subtitle="Confirming your address keeps your account recoverable.">
      <div className="rounded-xl border border-border bg-surface p-5 text-[13.5px]" role="status" aria-live="polite">
        {state === "working" && (
          <p className="flex items-center gap-2 text-muted">
            <Loader2 className="size-4 animate-spin" /> Confirming…
          </p>
        )}
        {state === "ok" && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="size-5 text-success" /> Your email is confirmed.
            </p>
            <Button asChild variant="primary" className="w-full">
              <Link href="/dashboard">Open Hilitr</Link>
            </Button>
          </div>
        )}
        {state === "error" && (
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-medium text-danger">
              <AlertTriangle className="size-5" /> {message || "This link is invalid or has expired."}
            </p>
            <p className="text-muted">Sign in and use “Resend confirmation” from the banner at the top of the app to get a fresh link.</p>
            <Button asChild variant="secondary" className="w-full">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="Confirming your email" subtitle="One moment.">
          <div role="status" aria-label="Loading" className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-9 w-full" />
          </div>
        </AuthShell>
      }
    >
      <Verify />
    </Suspense>
  );
}
