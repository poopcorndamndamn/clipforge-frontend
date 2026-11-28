"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api, ApiError, errorMessage } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/constants";
import type { InvitationInfo, Me } from "@/lib/types";
import { AuthShell } from "../../auth-shell";

const schema = z.object({ name: z.string().trim().min(1, "Enter your name").max(120), password: z.string().min(10, "Use at least 10 characters").max(200) });

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const info = useQuery({ queryKey: ["invite", token], queryFn: () => api.get<InvitationInfo>(`/invitations/${token}`), retry: false });
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { name: "", password: "" } });
  const e = form.formState.errors;

  const accept = async (body: { name?: string; password?: string }) => {
    setError(null);
    setBusy(true);
    try {
      const me = await api.post<Me>(`/invitations/${token}/accept`, body);
      qc.setQueryData(["me"], me);
      router.replace("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.code === "login_required") router.push(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (info.isLoading)
    return (
      <AuthShell title="Invitation" subtitle="Checking your invitation…">
        <Loader2 className="size-5 animate-spin text-muted" />
      </AuthShell>
    );
  if (info.error || !info.data)
    return (
      <AuthShell title="Invitation unavailable" subtitle="This invitation can't be used.">
        <div role="alert" className="space-y-3 rounded-xl border border-danger/30 bg-danger/[0.06] p-4 text-[13.5px]">
          <p className="flex items-center gap-2 font-medium text-danger">
            <AlertTriangle className="size-4" /> {errorMessage(info.error)}
          </p>
          <Link href="/login" className="font-medium text-accent-strong hover:underline">
            Go to sign in
          </Link>
        </div>
      </AuthShell>
    );
  const d = info.data;
  return (
    <AuthShell title={`Join ${d.workspace_name}`} subtitle={`${d.invited_by ?? "A teammate"} invited you to collaborate.`}>
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-4 text-[13px]">
        <UserPlus className="size-4 text-accent-strong" />
        <span className="font-medium">{d.email}</span>
        <Badge tone="accent">{ROLE_LABELS[d.role]}</Badge>
      </div>
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
          {error}
        </div>
      )}
      {d.user_exists ? (
        <div className="space-y-3">
          <p className="text-[13.5px] text-muted">You already have a CLIPFORGE account with this email. Accept to add this workspace to it.</p>
          <Button variant="primary" size="lg" className="w-full" loading={busy} onClick={() => accept({})}>
            Accept invitation
          </Button>
          <p className="text-center text-xs text-subtle">You'll be asked to sign in first if you aren't already.</p>
        </div>
      ) : (
        <form onSubmit={form.handleSubmit((v) => accept(v))} className="space-y-4" noValidate>
          <Field label="Your name" htmlFor="name" error={e.name?.message}>
            <Input id="name" autoComplete="name" autoFocus {...form.register("name")} aria-invalid={!!e.name} />
          </Field>
          <Field label="Choose a password" htmlFor="password" error={e.password?.message} hint="At least 10 characters. You set it — nobody else sees it.">
            <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} aria-invalid={!!e.password} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>
            Create account &amp; join
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
