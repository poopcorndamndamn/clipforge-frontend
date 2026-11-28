"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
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

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters").max(200),
  workspace_name: z.string().trim().min(2, "Use at least 2 characters").max(120),
});
type Values = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "", password: "", workspace_name: "" } });
  const e = form.formState.errors;

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      const me = await api.post<Me>("/auth/register", v);
      qc.setQueryData(["me"], me);
      router.replace("/dashboard");
    } catch (err) {
      setFormError(errorMessage(err));
    }
  });

  return (
    <AuthShell title="Create your workspace" subtitle="You'll be the owner. Invite your team once you're in.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError && (
          <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
            {formError}
          </div>
        )}
        <Field label="Workspace name" htmlFor="workspace_name" error={e.workspace_name?.message}>
          <Input id="workspace_name" autoFocus placeholder="e.g. Northlight Media" aria-invalid={!!e.workspace_name} {...form.register("workspace_name")} />
        </Field>
        <Field label="Your name" htmlFor="name" error={e.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={!!e.name} {...form.register("name")} />
        </Field>
        <Field label="Work email" htmlFor="email" error={e.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!e.email} {...form.register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={e.password?.message} hint="At least 10 characters.">
          <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!e.password} {...form.register("password")} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={form.formState.isSubmitting}>
          Create workspace
        </Button>
        <p className="text-xs text-muted">By continuing you confirm you will only upload content you own or are authorised to process.</p>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-accent-strong hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
