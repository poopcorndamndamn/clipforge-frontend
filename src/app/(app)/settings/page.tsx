"use client";

import { AlertCircle, Check, CheckCircle2, Copy, Gauge, KeyRound, ScrollText, Server, ShieldAlert, Trash2, UserCog } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ErrorState, KeyValue, PageHeader, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import { useConfirm } from "@/components/app/confirm";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { ApiKey, ApiKeyCreated, AuditEntry, Engines, Limits, Me, Usage, Workspace } from "@/lib/types";
import { formatBytes, formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import { ApiError } from "@/lib/api";

export default function SettingsPage() {
  const { can } = useSession();
  return (
    <>
      <PageHeader title="Settings" description="Workspace policies, API access, usage and the audit trail." />
      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="account">
            <UserCog className="size-4" /> My account
          </TabsTrigger>
          {can("apikey:manage") && (
            <TabsTrigger value="api">
              <KeyRound className="size-4" /> API keys
            </TabsTrigger>
          )}
          <TabsTrigger value="usage">
            <Gauge className="size-4" /> Plan &amp; limits
          </TabsTrigger>
          <TabsTrigger value="system">
            <Server className="size-4" /> Processing engines
          </TabsTrigger>
          {can("audit:read") && (
            <TabsTrigger value="audit">
              <ScrollText className="size-4" /> Audit log
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="general">
          <General />
        </TabsContent>
        <TabsContent value="account">
          <Account />
        </TabsContent>
        {can("apikey:manage") && (
          <TabsContent value="api">
            <ApiKeys />
          </TabsContent>
        )}
        <TabsContent value="usage">
          <UsageTab />
        </TabsContent>
        <TabsContent value="system">
          <SystemTab />
        </TabsContent>
        {can("audit:read") && (
          <TabsContent value="audit">
            <AuditTab />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

/* ---------------------------------------------------------------- general */
function General() {
  const { workspace, can } = useSession();
  const [name, setName] = useState(workspace.name);
  useEffect(() => setName(workspace.name), [workspace.name]);
  const editable = can("settings:manage");
  // The session's workspace context is cached under ["ws", wid, "context"]; invalidating it refreshes names/policies app-wide.
  const save = useWsMutation<Partial<Workspace>, Workspace>((w, body) => api.patch(`/workspaces/${w}`, body), { success: "Saved", invalidate: [["context"]] });
  return (
    <div className="max-w-2xl space-y-5">
      <Panel className="p-5">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ name: name.trim() });
          }}
        >
          <Field label="Workspace name" htmlFor="s-name">
            <Input id="s-name" value={name} disabled={!editable} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} />
          </Field>
          <Field label="Default transcript language" htmlFor="s-lang" hint="Used as a hint for speech recognition. Use a code like en, es, de.">
            <Input id="s-lang" defaultValue={workspace.default_language} disabled={!editable} maxLength={16} onBlur={(e) => e.target.value !== workspace.default_language && editable && save.mutate({ default_language: e.target.value.trim() || "en" })} />
          </Field>
          {editable && (
            <Button type="submit" variant="primary" disabled={name.trim() === workspace.name || name.trim().length < 2} loading={save.isPending}>
              Save name
            </Button>
          )}
        </form>
      </Panel>
      <Panel>
        <PanelHeader title="Rights & AI policies" />
        <div className="divide-y divide-border">
          <PolicyRow
            title="Require a second person to approve"
            body="The person who requested an export or submitted a licence can't approve it themselves. Recommended once you have more than one rights manager."
            checked={workspace.require_separate_approver}
            disabled={!editable}
            onChange={(v) => save.mutate({ require_separate_approver: v })}
          />
          <PolicyRow
            title="Allow external AI processing"
            body="Off by default. Local processing (FFmpeg, PySceneDetect, local Whisper) never leaves this machine. Turning this on only permits an externally configured transcription provider if the server has credentials for one; audio would then be sent to that provider."
            checked={workspace.external_ai_consent}
            disabled={!editable}
            onChange={(v) => save.mutate({ external_ai_consent: v })}
            tone={workspace.external_ai_consent ? "warning" : undefined}
          />
        </div>
      </Panel>
      {can("workspace:delete") && <DangerZone />}
    </div>
  );
}

function DangerZone() {
  const { workspace, wid, workspaces } = useSession();
  const qc = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const del = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.post(`/workspaces/${wid}/delete`, { confirm_name: typed });
      try {
        localStorage.removeItem("cf:workspace");
      } catch {
        /* ignore */
      }
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Workspace deleted");
      router.replace(workspaces.length > 1 ? "/dashboard" : "/login");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not delete the workspace");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel className="border-danger/30">
      <PanelHeader title={<span className="flex items-center gap-2 text-danger"><ShieldAlert className="size-4" /> Danger zone</span>} />
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <p className="max-w-lg text-[13px] text-muted">Permanently delete this workspace with all projects, media, clips, exports, licences, evidence and team access. Stored files are erased. This cannot be undone.</p>
        <Button variant="danger" onClick={() => setOpen(true)}>
          <Trash2 /> Delete workspace
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Delete “{workspace.name}”?</DialogTitle>
            <DialogDescription>Everything in this workspace is erased immediately. Type the workspace name to confirm.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <Field label="Workspace name" htmlFor="del-name" error={err ?? undefined}>
              <Input id="del-name" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={workspace.name} autoFocus />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={typed !== workspace.name} loading={busy} onClick={del}>
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

function Account() {
  const { user } = useSession();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [name, setName] = useState(user.name);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwErr, setPwErr] = useState<string | null>(null);
  const saveName = useMutationLike(async () => {
    const me = await api.patch<Me>("/auth/me", { name: name.trim() });
    qc.setQueryData(["me"], me);
    toast.success("Profile updated");
  });
  const changePw = useMutationLike(async () => {
    setPwErr(null);
    try {
      await api.post("/auth/change-password", { current_password: cur, new_password: next });
      setCur("");
      setNext("");
      toast.success("Password changed. Your other devices were signed out.");
    } catch (e) {
      setPwErr(e instanceof ApiError ? e.message : "Could not change the password");
    }
  });
  const resend = useMutationLike(async () => {
    const r = await api.post<{ already_verified: boolean; email_configured: boolean }>("/auth/resend-verification");
    toast[r.email_configured ? "success" : "warning"](r.already_verified ? "Already confirmed" : r.email_configured ? "Confirmation email sent" : "Email delivery isn't configured on this server");
  });
  const others = useMutationLike(async () => {
    const r = await confirm({ title: "Sign out of other devices?", description: "Every other browser and device is signed out. This one stays signed in.", confirmLabel: "Sign out others" });
    if (r.confirmed) {
      await api.post("/auth/logout-others");
      toast.success("Other sessions were signed out");
    }
  });
  return (
    <div className="max-w-2xl space-y-5">
      <Panel className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Profile</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveName.run();
          }}
        >
          <Field label="Name" htmlFor="a-name">
            <Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="a-email" hint={user.email_verified ? "Confirmed" : "Not confirmed yet"}>
            <div className="flex gap-2">
              <Input id="a-email" value={user.email} disabled />
              {!user.email_verified && (
                <Button type="button" variant="secondary" loading={resend.busy} onClick={() => resend.run()}>
                  Resend confirmation
                </Button>
              )}
            </div>
          </Field>
          <Button type="submit" variant="primary" disabled={!name.trim() || name.trim() === user.name} loading={saveName.busy}>
            Save profile
          </Button>
        </form>
      </Panel>
      <Panel className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Password</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            changePw.run();
          }}
        >
          <Field label="Current password" htmlFor="a-cur">
            <Input id="a-cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="New password" htmlFor="a-new" error={pwErr ?? undefined} hint="At least 10 characters. Changing it signs out every other device.">
            <Input id="a-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" disabled={!cur || next.length < 10} loading={changePw.busy}>
            Change password
          </Button>
        </form>
      </Panel>
      <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Sessions</h2>
          <p className="text-[13px] text-muted">Lost a device or used a shared computer? Sign out everywhere else.</p>
        </div>
        <Button variant="secondary" loading={others.busy} onClick={() => others.run()}>
          Sign out other devices
        </Button>
      </Panel>
    </div>
  );
}

/** Tiny helper: run an async action with a busy flag (errors surface as toasts). */
function useMutationLike(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async () => {
      setBusy(true);
      try {
        await fn();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        setBusy(false);
      }
    },
  };
}

function PolicyRow({ title, body, checked, onChange, disabled, tone }: { title: string; body: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; tone?: "warning" }) {
  const id = `pol-${title.replace(/\W+/g, "-")}`;
  return (
    <div className="flex items-start justify-between gap-6 px-5 py-4">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="flex items-center gap-2 text-[13.5px] font-medium">
          {title} {tone && <Badge tone="warning">Sends data off-machine</Badge>}
        </span>
        <span className="mt-0.5 block text-[13px] text-muted">{body}</span>
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

/* ---------------------------------------------------------------- api keys */
function ApiKeys() {
  const keys = useWsQuery<ApiKey[]>(["api-keys"], "/api-keys");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<ApiKeyCreated | null>(null);
  const create = useWsMutation<void, ApiKeyCreated>((w) => api.post(`/workspaces/${w}/api-keys`, { name: name.trim() }), { invalidate: [["api-keys"]], onSuccess: (k) => (setOpen(false), setName(""), setCreated(k)) });
  const revoke = useWsMutation<string>((w, id) => api.del(`/workspaces/${w}/api-keys/${id}`), { success: "Key revoked", invalidate: [["api-keys"]] });
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[13px] text-muted">
          Keys authorise the analytics ingestion endpoint (<code className="font-mono text-xs">POST /api/v1/analytics/events</code>). They are stored hashed and shown once. Server-side use only — never embed in frontend code.
        </p>
        <Button variant="primary" onClick={() => setOpen(true)}>
          Create key
        </Button>
      </div>
      {keys.error ? (
        <ErrorState error={keys.error} onRetry={keys.refetch} />
      ) : keys.isLoading ? (
        <SkeletonRows rows={2} />
      ) : !keys.data?.length ? (
        <Panel className="p-8 text-center text-[13px] text-muted">No API keys yet.</Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-border">
            {keys.data.map((k) => (
              <li key={k.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium">{k.name}</div>
                  <div className="font-mono text-xs text-muted">cf_{k.prefix}_••••••••</div>
                  <div className="text-xs text-subtle">
                    Created {formatDate(k.created_at)} · {k.last_used_at ? `last used ${formatDateTime(k.last_used_at)}` : "never used"}
                  </div>
                </div>
                {k.revoked_at ? (
                  <Badge tone="danger">Revoked</Badge>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => revoke.mutate(k.id)}>
                    <Trash2 /> Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Field label="Name" htmlFor="k-name" hint="Where will it be used? e.g. “Web player”">
              <Input id="k-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={name.trim().length < 2} loading={create.isPending} onClick={() => create.mutate()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Copy your key now</DialogTitle>
            <DialogDescription>For security it won&apos;t be shown again.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-xs">{created?.key}</code>
              <Button variant="secondary" size="icon-sm" aria-label="Copy key" onClick={() => navigator.clipboard.writeText(created?.key ?? "").then(() => toast.success("Copied"))}>
                <Copy />
              </Button>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="primary" onClick={() => setCreated(null)}>
              <Check /> Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------------------------------------------------------- usage */
function UsageTab() {
  const { data, error, refetch } = useWsQuery<Usage>(["usage"], "/usage");
  const limits = useWsQuery<Limits>(["limits"], "/limits");
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <SkeletonRows rows={3} />;
  const row = (label: string, ratio: number, text: string) => (
    <div>
      <div className="mb-1.5 flex justify-between text-[13px]">
        <span>{label}</span>
        <span className="tabular text-muted">{text}</span>
      </div>
      <Progress value={ratio} tone={ratio > 0.9 ? "danger" : "accent"} />
    </div>
  );
  const l = limits.data;
  return (
    <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
      <Panel className="space-y-5 p-5">
        <h2 className="text-sm font-semibold">Current usage</h2>
        {row("Storage", data.storage_bytes / 1024 ** 3 / data.storage_quota_gb, `${formatBytes(data.storage_bytes)} of ${data.storage_quota_gb} GB`)}
        {row("Processing this month", data.processing_minutes / data.processing_quota_minutes, `${formatNumber(data.processing_minutes)} of ${data.processing_quota_minutes} min`)}
        <dl className="divide-y divide-border border-t border-border pt-1">
          <KeyValue label="Media files">{formatBytes(data.storage_breakdown.media)}</KeyValue>
          <KeyValue label="Exports">{formatBytes(data.storage_breakdown.exports)}</KeyValue>
          <KeyValue label="Rights evidence">{formatBytes(data.storage_breakdown.evidence)}</KeyValue>
          <KeyValue label="Exports this month">{data.exports_this_month}</KeyValue>
          <KeyValue label="Team members">{data.members}</KeyValue>
        </dl>
      </Panel>
      <Panel className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-sm font-semibold">Plan &amp; limits</h2>
          <Badge tone="accent" className="capitalize">
            {data.plan}
          </Badge>
        </div>
        <dl className="divide-y divide-border">
          <KeyValue label="Largest upload">{l ? formatBytes(l.max_upload_bytes) : "…"}</KeyValue>
          <KeyValue label="Longest video">{l ? `${l.max_video_minutes} minutes` : "…"}</KeyValue>
          <KeyValue label="Storage quota">{data.storage_quota_gb} GB</KeyValue>
          <KeyValue label="Processing per month">{data.processing_quota_minutes} minutes</KeyValue>
        </dl>
        <p className="mt-4 text-[13px] text-muted">
          These limits are enforced by the server on every upload and processing request. To raise a limit or change plan, contact{" "}
          <a className="font-medium text-accent-strong hover:underline" href="/contact">
            the CLIPFORGE team
          </a>
          .
        </p>
      </Panel>
    </div>
  );
}

/* ---------------------------------------------------------------- engines */
function SystemTab() {
  const { data, error, refetch } = useWsQuery<Engines>(["engines"], "/engines");
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <SkeletonRows rows={3} />;
  return (
    <div className="max-w-3xl space-y-5">
      <Panel>
        <PanelHeader title="Video processing" description="Everything runs locally on CPU. No footage is uploaded to external services." />
        <dl className="divide-y divide-border px-5">
          <KeyValue label="FFmpeg">
            <span className="font-mono text-xs">{data.ffmpeg}</span>
          </KeyValue>
          <KeyValue label="Scene detection">
            {data.scene_detection.id === "pyscenedetect" ? <Badge tone="success">PySceneDetect {data.scene_detection.version}</Badge> : <Badge tone="warning">FFmpeg fallback</Badge>}
          </KeyValue>
        </dl>
      </Panel>
      <Panel>
        <PanelHeader title="Transcription engines" />
        <ul className="divide-y divide-border">
          {data.transcription.map((t) => (
            <li key={t.id} className="flex items-start gap-3 px-5 py-3.5">
              {t.available ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <AlertCircle className="mt-0.5 size-4 shrink-0 text-subtle" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13.5px] font-medium">
                  {t.label} <Badge tone={t.local ? "success" : "warning"}>{t.local ? "Local" : "External"}</Badge>
                </div>
                <div className="text-xs text-muted">{t.available ? "Available" : t.reason}</div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

/* ---------------------------------------------------------------- audit */
function AuditTab() {
  const [filter, setFilter] = useState("all");
  const { data, error, isLoading, refetch } = useWsQuery<AuditEntry[]>(["audit", filter], `/audit?limit=200${filter !== "all" ? `&action=${filter}` : ""}`);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted">Every sensitive action — uploads, rights changes, approvals, downloads, role changes — is recorded with who, what and when.</p>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-44" aria-label="Filter audit log">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All activity</SelectItem>
            <SelectItem value="licence">Licences</SelectItem>
            <SelectItem value="export">Exports</SelectItem>
            <SelectItem value="distribution">Distribution</SelectItem>
            <SelectItem value="media">Media</SelectItem>
            <SelectItem value="team">Team</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <SkeletonRows />
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-xs text-subtle">
                <th className="px-5 py-2.5 font-medium">When</th>
                <th className="px-3 py-2.5 font-medium">Who</th>
                <th className="px-3 py-2.5 font-medium">Action</th>
                <th className="px-5 py-2.5 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data?.map((a) => (
                <tr key={a.id} className="align-top hover:bg-surface-2/40">
                  <td className="whitespace-nowrap px-5 py-2.5 text-muted">{formatDateTime(a.created_at)}</td>
                  <td className="px-3 py-2.5">{a.actor_label}</td>
                  <td className="px-3 py-2.5">
                    <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{a.action}</code>
                  </td>
                  <td className="max-w-md truncate px-5 py-2.5 font-mono text-xs text-muted" title={JSON.stringify(a.meta)}>
                    {Object.keys(a.meta).length ? JSON.stringify(a.meta) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.length && <p className="px-5 py-8 text-center text-muted">No matching activity.</p>}
        </Panel>
      )}
    </div>
  );
}
