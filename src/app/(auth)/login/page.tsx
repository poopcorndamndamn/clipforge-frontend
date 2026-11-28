"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, errorMessage } from "@/lib/api";
import type { Me } from "@/lib/types";
import { AuthShell } from "../auth-shell";

const schema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type Values = z.infer<typeof schema>;
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export default function LoginPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      const me = await api.post<Me>("/auth/login", v);
      qc.setQueryData(["me"], me);
      router.replace(new URLSearchParams(window.location.search).get("next")?.startsWith("/") ? (new URLSearchParams(window.location.search).get("next") as string) : "/dashboard");
    } catch (e) {
      setFormError(errorMessage(e));
    }
  });

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Pick up where your team left off.">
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

      {DEMO && (
        <div className="mt-6 rounded-xl border border-border bg-surface p-4">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-medium">
            <Info className="size-4 text-blue" /> Demo workspace
          </div>
          <p className="mb-3 text-xs text-muted">Seeded with synthetic, non-explicit footage. Sign in as a role to see what each can do.</p>
          <div className="grid gap-1.5">
            {[
              ["demo@clipforge.dev", "Owner"],
              ["rights@clipforge.dev", "Rights manager"],
              ["editor@clipforge.dev", "Editor"],
              ["viewer@clipforge.dev", "Viewer"],
            ].map(([email, role]) => (
              <button
                key={email}
                type="button"
                onClick={() => {
                  form.setValue("email", email!);
                  form.setValue("password", "ClipForge!Demo2025");
                  void onSubmit();
                }}
                className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-left text-[13px] transition-colors hover:border-border-strong hover:bg-surface-3"
              >
                <span>{role}</span>
                <span className="font-mono text-xs text-muted">{email}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-center text-[13px] text-muted">
        New to CLIPFORGE?{" "}
        <Link href="/register" className="font-medium text-accent-strong hover:underline">
          Create a workspace
        </Link>
      </p>
    </AuthShell>
  );
}
