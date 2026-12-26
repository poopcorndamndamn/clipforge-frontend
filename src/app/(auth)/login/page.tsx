"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ProviderButtons } from "@/components/auth/provider-buttons";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import { PROVIDER_ERRORS, safeNext } from "@/lib/safe-next";
import { postSessionSignal } from "@/lib/session-sync";
import type { Me } from "@/lib/types";
import { AuthShell } from "../auth-shell";

const schema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Values = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  // a provider sign-in that failed sends the browser back here as /login?error=<code>
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code) setFormError(PROVIDER_ERRORS[code] ?? "Sign-in did not complete. Please try again.");
  }, []);

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      const me = await api.post<Me>("/auth/login", v);
      qc.setQueryData(["me"], me);
      postSessionSignal({ type: "login", userId: me.user.id });
      router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    } catch (e) {
      setFormError(errorMessage(e));
    }
  });

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Pick up where you left off.">
      <ProviderButtons onError={setFormError} />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError && (
          <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
            {formError}
          </div>
        )}
        <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" autoFocus placeholder="you@company.com" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
          <div className="relative">
            <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="pr-10" aria-invalid={!!form.formState.errors.password} {...form.register("password")} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground">
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-[13px] text-muted hover:text-foreground hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        New to Hilitr?{" "}
        <Link href="/register" className="font-medium text-accent-strong hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
