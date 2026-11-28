"use client";

import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "../auth-shell";

function Verify() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "ok" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("This link is missing its token.");
      return;
    }
    let cancelled = false;
    api
      .post("/auth/verify-email", { token })
      .then(() => !cancelled && setState("ok"))
      .catch((e) => !cancelled && (setState("error"), setMessage(errorMessage(e))));
    return () => {
      cancelled = true;
    };
  }, [token]);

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
              <Link href="/dashboard">Open CLIPFORGE</Link>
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
    <Suspense fallback={null}>
      <Verify />
    </Suspense>
  );
}
