"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, KeyRound, Plus } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CopyButton } from "@/components/app/agent-setup";
import { useConfirm } from "@/components/app/confirm";
import { EmptyState, ErrorState, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import {
  KEY_NAME_MAX,
  MAX_ACTIVE_KEYS,
  SCOPES,
  claudeAddCommand,
  createErrorMessage,
  lastUsedLabel,
  maskedKey,
  scopeLabel,
  slotsLeft,
  splitKeys,
  validateKeyName,
  type ApiKeyCreated,
  type ApiKeyRow,
  type ApiKeyScope,
} from "@/lib/api-keys";
import { useApiMutation, useApiQuery, useSession } from "@/lib/session";
import { formatDate } from "@/lib/utils";

/** Create, list and revoke personal API keys. The plaintext key lives only in this component's state, only until it is dismissed. */
export function ApiKeysPanel() {
  const { user } = useSession();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const q = useApiQuery<ApiKeyRow[]>(["api-keys"], "/api-keys");
  const [name, setName] = useState("");
  const [scope, setScope] = useState<ApiKeyScope>("read");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<ApiKeyCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const scopeId = useId();

  const { active, revoked } = useMemo(() => splitKeys(q.data ?? []), [q.data]);
  const left = slotsLeft(active.length);
  const nameError = validateKeyName(name);
  const full = q.data !== undefined && left === 0;

  // Created with a plain request, not a mutation: a mutation would keep the response (and the key) in the query client's cache.
  const create = async () => {
    setTouched(true);
    setFormError(null);
    if (nameError || full) return;
    setBusy(true);
    try {
      const made = await api.post<ApiKeyCreated>("/api-keys", { name: name.trim(), scope });
      setFresh(made);
      setCopied(false);
      setName("");
      setTouched(false);
      await qc.invalidateQueries({ queryKey: ["u", user.id, "api-keys"] });
    } catch (e) {
      setFormError(createErrorMessage(e));
      await qc.invalidateQueries({ queryKey: ["u", user.id, "api-keys"] });
    } finally {
      setBusy(false);
    }
  };

  const revoke = useApiMutation<ApiKeyRow>((k) => api.del(`/api-keys/${k.id}`), { invalidate: [["api-keys"]], success: "Key revoked. It stops working on its next request." });
  const askRevoke = async (k: ApiKeyRow) => {
    const r = await confirm({
      title: `Revoke "${k.name}"?`,
      description: `Anything using this key (${maskedKey(k.prefix)}) stops working straight away. Revoking cannot be undone; make a new key if you need one again.`,
      confirmLabel: "Revoke key",
      tone: "danger",
    });
    if (r.confirmed) revoke.mutate(k);
  };

  const dismiss = async () => {
    if (!copied) {
      const r = await confirm({
        title: "You have not copied this key",
        description: "It is shown only once. If you close it now you will have to revoke it and make a new key.",
        confirmLabel: "Close anyway",
        tone: "danger",
      });
      if (!r.confirmed) return;
    }
    setFresh(null);
  };

  return (
    <Panel>
      <PanelHeader
        title="API keys"
        description={q.data ? `${active.length} of ${MAX_ACTIVE_KEYS} in use. A key lets an app act as you, so treat it like a password.` : "A key lets an app act as you, so treat it like a password."}
      />

      {fresh && <NewKey made={fresh} copied={copied} onCopied={() => setCopied(true)} onDismiss={() => void dismiss()} />}

      <form
        className="grid grid-cols-1 gap-4 border-b border-border p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <div className="space-y-4">
          <Field label="Name" htmlFor="key-name" hint="Say where it will be used, like “laptop Claude Code”." error={touched ? (nameError ?? formError ?? undefined) : (formError ?? undefined)}>
            <Input id="key-name" value={name} maxLength={KEY_NAME_MAX} autoComplete="off" aria-invalid={touched && !!nameError} onChange={(e) => setName(e.target.value)} />
          </Field>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-[13px] font-medium">What can it do?</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SCOPES.map((s) => (
                <label key={s.value} className="relative block cursor-pointer">
                  <input type="radio" name={scopeId} value={s.value} checked={scope === s.value} onChange={() => setScope(s.value)} className="peer sr-only" />
                  <span className="block h-full rounded-xl border border-border bg-surface-2 p-3 transition-colors hover:border-border-strong peer-checked:border-accent peer-checked:bg-surface-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
                    <span className="flex items-center justify-between gap-2 text-[13.5px] font-medium">
                      {s.label}
                      <span aria-hidden className={`size-3.5 rounded-full border-2 ${scope === s.value ? "border-accent bg-accent shadow-[inset_0_0_0_2px_var(--surface-3)]" : "border-border-strong"}`} />
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">{s.detail}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="md:pt-[1.625rem]">
          <Button type="submit" variant="primary" loading={busy} disabled={full}>
            <Plus /> Create key
          </Button>
          {full && <p className="mt-2 max-w-48 text-xs text-warning">All {MAX_ACTIVE_KEYS} keys are in use. Revoke one to make room.</p>}
        </div>
      </form>

      <div className="p-5">
        {q.isLoading ? (
          <SkeletonRows rows={3} />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} title="Couldn't load your keys" className="py-8" />
        ) : active.length === 0 && revoked.length === 0 ? (
          <EmptyState compact icon={KeyRound} title="No keys yet" description="Make one above, then paste it into the setup below. Start with read only if you are unsure." />
        ) : (
          <>
            {active.length === 0 ? (
              <p className="text-[13px] text-muted">No active keys. Anything that used a key has stopped working.</p>
            ) : (
              <ul aria-label="Active keys" className="divide-y divide-border rounded-xl border border-border">
                {active.map((k) => (
                  <KeyItem key={k.id} k={k} revoking={revoke.isPending && revoke.variables?.id === k.id} onRevoke={() => void askRevoke(k)} />
                ))}
              </ul>
            )}
            {revoked.length > 0 && (
              <details className="group mt-4">
                <summary className="cursor-pointer rounded text-[13px] text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Revoked keys ({revoked.length})</summary>
                <ul aria-label="Revoked keys" className="mt-3 divide-y divide-border rounded-xl border border-border">
                  {revoked.map((k) => (
                    <KeyItem key={k.id} k={k} />
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

function KeyItem({ k, onRevoke, revoking }: { k: ApiKeyRow; onRevoke?: () => void; revoking?: boolean }) {
  const dead = k.revoked_at !== null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`truncate text-[13.5px] font-medium ${dead ? "text-muted line-through" : ""}`}>{k.name}</span>
          <Badge tone={k.scope === "write" && !dead ? "warning" : "neutral"}>{scopeLabel(k.scope)}</Badge>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          <code className="font-mono text-[11.5px] text-foreground">{maskedKey(k.prefix)}</code>
          <span>Made {formatDate(k.created_at)}</span>
          <span>{dead ? `Revoked ${formatDate(k.revoked_at)}` : lastUsedLabel(k.last_used_at)}</span>
        </p>
      </div>
      {!dead && onRevoke && (
        <Button variant="danger" size="sm" loading={revoking} onClick={onRevoke} aria-label={`Revoke key ${k.name}`}>
          Revoke
        </Button>
      )}
    </li>
  );
}

/** One-time reveal. Moves focus to the heading so a screen reader announces it, and offers the ready-to-run Claude Code command. */
function NewKey({ made, copied, onCopied, onDismiss }: { made: ApiKeyCreated; copied: boolean; onCopied: () => void; onDismiss: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [made.id]);
  return (
    <div role="region" aria-labelledby="new-key-title" className="border-b border-accent/40 bg-accent/5 p-5">
      <h3 id="new-key-title" ref={heading} tabIndex={-1} className="text-[15px] font-semibold focus:outline-none">
        Copy your new key now
      </h3>
      <p className="mt-1 flex items-start gap-2 text-[13px] text-warning">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>This is the only time Hilitr shows it. Hilitr keeps just a fingerprint, so a lost key cannot be recovered. Do not paste it in a chat, a screenshot or a repository.</span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="new-key-value" className="sr-only">
          Your new API key
        </label>
        <input
          id="new-key-value"
          readOnly
          value={made.key}
          spellCheck={false}
          autoComplete="off"
          onFocus={(e) => e.currentTarget.select()}
          className="h-9 min-w-0 flex-1 rounded-lg border border-border-strong bg-background px-3 font-mono text-[12.5px] text-foreground focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
        />
        <CopyButton text={made.key} label="Copy key" variant="primary" onCopied={onCopied} />
        <CopyButton text={claudeAddCommand(made.key)} label="Copy Claude Code command" onCopied={onCopied} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {made.name} &middot; {scopeLabel(made.scope)} &middot; starts with <code className="font-mono text-foreground">{made.prefix}</code>
        </p>
        <Button variant={copied ? "secondary" : "ghost"} size="sm" onClick={onDismiss}>
          I have saved it
        </Button>
      </div>
    </div>
  );
}
