"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "../auth-shell";

const schema = z
  .object({ password: z.string().min(10, "Use at least 10 characters").max(200), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { password: "", confirm: "" } });
  const e = form.formState.errors;

  const submit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, new_password: v.password });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  if (!token) {
    return (
      <AuthShell title="Link incomplete" subtitle="This reset link is missing its token.">
        <Link href="/forgot-password" className="font-medium text-accent-strong hover:underline">
          Request a new link
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Choose a new password" subtitle="Pick something long and unique. You'll be signed out on all other devices.">
      {done ? (
        <div className="space-y-4 rounded-xl border border-border bg-surface p-5 text-[13.5px]" role="status">
          <CheckCircle2 className="size-6 text-success" />
          <p>Your password was changed.</p>
          <Button asChild variant="primary" className="w-full">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && (
            <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
              {error}{" "}
              {/expired|invalid|used/i.test(error) && (
                <Link href="/forgot-password" className="font-medium underline">
                  Request a new link
                </Link>
              )}
            </div>
          )}
          <Field label="New password" htmlFor="password" error={e.password?.message} hint="At least 10 characters. Avoid common passwords and your name or email.">
            <Input id="password" type="password" autoComplete="new-password" autoFocus {...form.register("password")} aria-invalid={!!e.password} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm" error={e.confirm?.message}>
            <Input id="confirm" type="password" autoComplete="new-password" {...form.register("confirm")} aria-invalid={!!e.confirm} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
            Change password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
