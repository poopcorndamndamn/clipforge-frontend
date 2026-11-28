"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "../auth-shell";

const schema = z.object({ email: z.string().trim().email("Enter a valid email") });

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const submit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await api.post("/auth/forgot-password", v);
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we'll send you a link to choose a new password.">
      {sent ? (
        <div className="space-y-4 rounded-xl border border-border bg-surface p-5 text-[13.5px]" role="status">
          <MailCheck className="size-6 text-success" />
          <p>
            If an account exists for <b>{form.getValues("email")}</b>, a reset link is on its way. It's valid for one hour and works once.
          </p>
          <p className="text-muted">Nothing arrived? Check spam, or ask your workspace admin to confirm the address on your account.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && (
            <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
              {error}
            </div>
          )}
          <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" autoFocus {...form.register("email")} aria-invalid={!!form.formState.errors.email} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-[13px] text-muted">
        <Link href="/login" className="font-medium text-accent-strong hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
