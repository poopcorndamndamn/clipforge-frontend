"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, CheckCircle2, Copy, Download, Globe, Link2Off, Package, Plug, RotateCw, Send, ShieldCheck, Webhook, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/confirm";
import { DecisionPanel } from "@/components/app/media-bits";
import { EmptyState, ErrorState, KeyValue, PageHeader, Panel, PanelHeader, Skeleton, SkeletonRows } from "@/components/app/page-bits";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tooltip } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { DISTRIBUTION_STATUS, EXPORT_STATUS, labelForUse } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { ApprovalEvent, Country, Decision, DistributionRecord, Export, Integration } from "@/lib/types";
import { cn, formatBytes, formatDateTime, formatDuration, relativeTime } from "@/lib/utils";

const FILTERS = [
  ["pending_approval", "Awaiting approval"],
  ["approved", "Approved"],
  ["queued,rendering", "Rendering"],
  ["invalidated,rejected,failed", "Blocked / failed"],
  ["", "All"],
] as const;

function DistributionPage() {
  const { can, wid } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const selectedId = params.get("export");
  const [filter, setFilter] = useState<string>("pending_approval");
  const exportsQ = useWsQuery<Export[]>(["exports", "all", filter], `/exports${filter ? `?status=${filter}` : ""}`, {
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "queued" || e.status === "rendering") ? 2000 : 12_000),
  });
  const selectedQ = useWsQuery<Export>(["export", selectedId], selectedId ? `/exports/${selectedId}` : null);
  const selected = selectedQ.data;
  const records = useWsQuery<DistributionRecord[]>(["distribution", "records"], "/distribution/records");
  const integrations = useWsQuery<Integration[]>(["integrations"], "/integrations");
  const select = (id: string | null) => router.replace(id ? `/distribution?export=${id}` : "/distribution");

  return (
    <>
      <PageHeader
        title="Distribution"
        description="Approve rendered exports, then download or deliver them. Nothing is published automatically — every release is an explicit, rights-checked decision."
      />
      <Tabs defaultValue="exports">
        <TabsList>
          <TabsTrigger value="exports">Exports &amp; approvals</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="log">Delivery log {records.data && <Badge>{records.data.length}</Badge>}</TabsTrigger>
        </TabsList>

        <TabsContent value="exports">
          <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter exports">
                {FILTERS.map(([v, l]) => (
                  <button
                    key={l}
                    onClick={() => setFilter(v)}
                    aria-pressed={filter === v}
                    className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", filter === v ? "border-accent/50 bg-accent/12 text-accent-strong" : "border-border text-muted hover:text-foreground")}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {exportsQ.error ? (
                <ErrorState error={exportsQ.error} onRetry={exportsQ.refetch} />
              ) : exportsQ.isLoading ? (
                <SkeletonRows rows={4} />
              ) : !exportsQ.data?.length ? (
                <EmptyState compact icon={CheckCircle2} title="Nothing here" description={filter === "pending_approval" ? "No exports are waiting for approval." : "No exports match this filter."} />
              ) : (
                <Panel>
                  <ul className="divide-y divide-border">
                    {exportsQ.data.map((e) => (
                      <li key={e.id}>
                        <button onClick={() => select(e.id)} className={cn("block w-full px-4 py-3.5 text-left transition-colors hover:bg-surface-2/60", selectedId === e.id && "bg-surface-2")} aria-current={selectedId === e.id}>
                          <div className="flex items-start justify-between gap-2">
                            <span className="min-w-0 truncate text-[13.5px] font-medium">{e.clip_title}</span>
                            <StatusBadge map={EXPORT_STATUS} value={e.status} />
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted">
                            {e.project_name} · {labelForUse(e.intended_use)} · {e.target_territory === "WORLDWIDE" ? "Worldwide" : e.target_territory}
                          </div>
                          <div className="mt-0.5 text-[11px] text-subtle">
                            {e.requested_by_name} · {relativeTime(e.created_at)}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>

            <div className="min-w-0">
              {!selectedId ? (
                <EmptyState icon={Send} title="Select an export" description="Review its rights summary and preview, then approve, download or distribute it." />
              ) : selectedQ.error ? (
                <ErrorState error={selectedQ.error} onRetry={selectedQ.refetch} />
              ) : !selected ? (
                <Skeleton className="h-96" />
              ) : (
                <ExportDetail key={selected.id} exp={selected} wid={wid} can={can} />
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="integrations">
          <IntegrationsTab items={integrations.data} loading={integrations.isLoading} error={integrations.error} refetch={integrations.refetch} />
        </TabsContent>

        <TabsContent value="log">
          <DeliveryLog records={records.data} loading={records.isLoading} error={records.error} refetch={records.refetch} wid={wid} />
        </TabsContent>
      </Tabs>
    </>
  );
}

/* ================================================================ export detail */
function ExportDetail({ exp, wid, can }: { exp: Export; wid: string; can: (p: string) => boolean }) {
  const confirm = useConfirm();
  const [distOpen, setDistOpen] = useState(false);
  const events = useWsQuery<ApprovalEvent[]>(["export-events", exp.id, exp.status], `/exports/${exp.id}/events`);
  const inv = [["exports"], ["export", exp.id], ["export-events", exp.id], ["dashboard"], ["distribution"]];
  const approve = useWsMutation<string, Export>((w, c) => api.post(`/workspaces/${w}/exports/${exp.id}/approve`, { comment: c }), { success: "Approved. Rights re-checked at the moment of approval.", invalidate: inv });
  const reject = useWsMutation<string, Export>((w, c) => api.post(`/workspaces/${w}/exports/${exp.id}/reject`, { comment: c }), { success: "Export rejected", invalidate: inv });
  const retry = useWsMutation<void, Export>((w) => api.post(`/workspaces/${w}/exports/${exp.id}/retry`), { success: "Render re-queued", invalidate: inv });
  const rc = exp.rights_check as unknown as Decision;
  const playable = exp.status === "pending_approval" || exp.status === "approved";

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-semibold tracking-tight">{exp.clip_title}</h2>
            <p className="text-[13px] text-muted">
              {exp.project_name} · {exp.preset.replace(/_/g, " ")} · {exp.width}×{exp.height} · {formatDuration(exp.duration_s)} · {formatBytes(exp.size_bytes)}
            </p>
          </div>
          <StatusBadge map={EXPORT_STATUS} value={exp.status} />
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-[220px_minmax(0,1fr)]">
          <div className="mx-auto w-full max-w-[220px]">
            {playable ? (
              <video src={`/api/workspaces/${wid}/exports/${exp.id}/stream`} controls preload="metadata" className="w-full rounded-lg border border-border bg-black" style={{ aspectRatio: `${exp.width}/${exp.height}` }} />
            ) : (
              <div className="checker grid place-items-center rounded-lg border border-border text-center text-xs text-muted" style={{ aspectRatio: `${exp.width || 9}/${exp.height || 16}` }}>
                {exp.status === "invalidated" ? "Access revoked" : exp.status === "rendering" || exp.status === "queued" ? `Rendering ${Math.round(exp.progress * 100)}%` : "No preview"}
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-4">
            <dl className="divide-y divide-border">
              <KeyValue label="Intended use">{labelForUse(exp.intended_use)}</KeyValue>
              <KeyValue label="Territory">{exp.target_territory === "WORLDWIDE" ? "Worldwide" : exp.target_territory}</KeyValue>
              <KeyValue label="Licence">
                <Link href={`/rights/${exp.licence_id}`} className="font-mono text-accent-strong hover:underline">
                  {exp.licence_reference}
                </Link>
              </KeyValue>
              <KeyValue label="Requested by">
                {exp.requested_by_name} · {relativeTime(exp.created_at)}
              </KeyValue>
              {exp.approved_by_name && (
                <KeyValue label="Approved by">
                  {exp.approved_by_name} · {formatDateTime(exp.approved_at)}
                </KeyValue>
              )}
              {exp.sha256 && (
                <KeyValue label="SHA-256">
                  <code className="font-mono text-xs text-muted">{exp.sha256.slice(0, 16)}…</code>
                </KeyValue>
              )}
            </dl>
            {exp.invalidated_reason && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-[13px] text-danger">
                {exp.invalidated_reason}
              </div>
            )}
            {exp.error && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-[13px] text-danger">
                {exp.error}
              </div>
            )}
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">Rights check at {rc?.checked_at ? formatDateTime(rc.checked_at) : "—"}</div>
              {rc && <DecisionPanel decision={rc} compact />}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          {exp.status === "failed" && can("export:request") && (
            <Button variant="secondary" loading={retry.isPending} onClick={() => retry.mutate()}>
              <RotateCw /> Retry render
            </Button>
          )}
          {exp.status === "pending_approval" && can("export:approve") && (
            <>
              <Button
                variant="danger"
                onClick={async () => {
                  const r = await confirm({ title: "Reject this export?", description: "Tell the editor what to change.", reasonLabel: "Reason", confirmLabel: "Reject export", tone: "danger" });
                  if (r.confirmed) reject.mutate(r.reason);
                }}
              >
                <XCircle /> Reject
              </Button>
              <Button
                variant="primary"
                loading={approve.isPending}
                onClick={async () => {
                  const r = await confirm({ title: "Approve for release?", description: "The rights check runs again right now. Approval allows download and distribution within the licence scope.", reasonLabel: "Note (optional)", reasonRequired: false, confirmLabel: "Approve export" });
                  if (r.confirmed) approve.mutate(r.reason);
                }}
              >
                <ShieldCheck /> Approve
              </Button>
            </>
          )}
          {exp.status === "pending_approval" && !can("export:approve") && <span className="mr-auto text-xs text-muted">A rights manager or admin must approve this export.</span>}
          {exp.status === "approved" && (
            <>
              {can("export:download") && (
                <Button asChild variant="secondary">
                  <a href={`/api/workspaces/${wid}/exports/${exp.id}/download`}>
                    <Download /> Download MP4
                  </a>
                </Button>
              )}
              {exp.has_captions && can("export:download") && (
                <Button asChild variant="ghost">
                  <a href={`/api/workspaces/${wid}/exports/${exp.id}/captions.srt`}>SRT</a>
                </Button>
              )}
              {can("distribution:publish") && (
                <Button variant="primary" onClick={() => setDistOpen(true)}>
                  <Send /> Distribute…
                </Button>
              )}
            </>
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Approval history" />
        {!events.data?.length ? (
          <p className="px-5 py-5 text-[13px] text-muted">No events yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {events.data.map((ev) => (
              <li key={ev.id} className="flex items-start gap-3 px-5 py-3 text-[13px]">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", ev.action === "approved" ? "bg-success" : ev.action === "requested" ? "bg-accent" : "bg-danger")} />
                <div className="min-w-0 flex-1">
                  <span className="font-medium capitalize">{ev.action}</span> <span className="text-muted">by {ev.actor_name}</span>
                  {ev.comment && <div className="text-muted">“{ev.comment}”</div>}
                </div>
                <span className="shrink-0 text-xs text-subtle">{formatDateTime(ev.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <DistributeDialog open={distOpen} onOpenChange={setDistOpen} exp={exp} wid={wid} />
    </div>
  );
}

function DistributeDialog({ open, onOpenChange, exp, wid }: { open: boolean; onOpenChange: (o: boolean) => void; exp: Export; wid: string }) {
  const [channel, setChannel] = useState<"package" | "webhook">("package");
  const [territory, setTerritory] = useState(exp.target_territory);
  const [confirmed, setConfirmed] = useState(false);
  const countries = useQuery({ queryKey: ["countries"], queryFn: () => api.get<Country[]>("/reference/countries"), staleTime: Infinity });
  const integrations = useWsQuery<Integration[]>(["integrations"], open ? "/integrations" : null);
  const webhook = integrations.data?.find((i) => i.provider === "webhook");
  const check = useWsQuery<Decision>(["dist-check", exp.id, territory], open ? `/rights/check?asset_id=${exp.asset_id}&use=${exp.intended_use}&territory=${territory}&duration_s=${exp.duration_s ?? 1}` : null);
  const go = useWsMutation<void, DistributionRecord>((w) => api.post(`/workspaces/${w}/exports/${exp.id}/distribute`, { channel, target_territory: territory, confirm_rights_reviewed: true }), {
    invalidate: [["distribution"], ["export-events", exp.id]],
    onSuccess: (rec) => {
      onOpenChange(false);
      setConfirmed(false);
      if (rec.status === "failed") toast.error(`Delivery failed: ${rec.detail}`);
      else if (rec.channel === "package") {
        toast.success("Package ready", {
          action: {
            label: "Download ZIP",
            onClick: () => {
              const a = document.createElement("a");
              a.href = `/api/workspaces/${wid}/distribution/records/${rec.id}/package`;
              a.click();
            },
          },
        });
      } else toast.success("Delivered to webhook");
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Distribute “{exp.clip_title}”</DialogTitle>
          <DialogDescription>This is a manual release. The rights check below is evaluated again on the server when you confirm.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label="Channel" htmlFor="d-channel">
            <Select value={channel} onValueChange={(v) => setChannel(v as "package" | "webhook")}>
              <SelectTrigger id="d-channel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="package">Download package (ZIP with rights certificate)</SelectItem>
                <SelectItem value="webhook" disabled={!webhook || webhook.status !== "connected"}>
                  Signed webhook {webhook?.status !== "connected" ? "(not configured)" : ""}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Territory of release" htmlFor="d-terr" hint="Must fall within the licensed territories.">
            <Select value={territory} onValueChange={setTerritory}>
              <SelectTrigger id="d-terr">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="WORLDWIDE">Worldwide</SelectItem>
                {countries.data?.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DecisionPanel decision={check.data} />
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-2/50 p-3 text-[13px]">
            <Checkbox checked={confirmed} onCheckedChange={(c) => setConfirmed(c === true)} className="mt-0.5" aria-label="Confirm rights reviewed" />
            <span>I have reviewed the rights summary and I&apos;m authorised to release this content.</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!confirmed || (check.data ? !check.data.allowed : true)} loading={go.isPending} onClick={() => go.mutate()}>
            <Send /> {channel === "package" ? "Prepare package" : "Send to webhook"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================ integrations */
function IntegrationsTab({ items, loading, error, refetch }: { items?: Integration[]; loading: boolean; error: unknown; refetch: () => void }) {
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const test = useWsMutation<void, Integration>((w) => api.post(`/workspaces/${w}/integrations/webhook/test`), { success: "Test sent", invalidate: [["integrations"]] });
  const rotate = useWsMutation<void, Integration>((w) => api.post(`/workspaces/${w}/integrations/webhook/rotate-secret`), { invalidate: [["integrations"]], onSuccess: (i) => setSecret(i.signing_secret ?? null) });
  const remove = useWsMutation<void>((w) => api.del(`/workspaces/${w}/integrations/webhook`), { success: "Webhook removed", invalidate: [["integrations"]] });
  const icon = (p: string) => (p === "package" ? Package : p === "webhook" ? Webhook : Globe);

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (loading) return <SkeletonRows rows={4} />;
  return (
    <>
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-border bg-surface-2/40 px-4 py-3 text-[13px] text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-strong" />
        Only integrations that actually work are connectable here. Social platforms need developer-app approval and per-account authorisation from the platform; until that exists, use the download package or your own signed webhook.
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {items?.map((i) => {
          const Icon = icon(i.provider);
          const blocked = i.status === "requires_provider_approval";
          return (
            <Panel key={i.provider} className={cn("p-5", blocked && "opacity-80")}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-2">
                  <Icon className="size-5 text-muted" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[14px] font-semibold">{i.label}</h3>
                    {i.status === "connected" && <Badge tone="success" dot>Available</Badge>}
                    {i.status === "not_configured" && <Badge tone="neutral">Not configured</Badge>}
                    {blocked && <Badge tone="warning">Needs provider approval</Badge>}
                  </div>
                  <p className="mt-1 text-[13px] text-muted">{i.description}</p>
                  {i.provider === "webhook" && i.endpoint_url && (
                    <div className="mt-2 truncate font-mono text-xs text-muted">
                      {i.endpoint_url}
                      {i.last_status && <span className="mt-0.5 block font-sans text-subtle">Last: {i.last_status}</span>}
                    </div>
                  )}
                </div>
              </div>
              {i.provider === "webhook" && can("integration:manage") && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                    <Plug /> {i.endpoint_url ? "Edit endpoint" : "Configure"}
                  </Button>
                  {i.endpoint_url && (
                    <>
                      <Button variant="ghost" size="sm" loading={test.isPending} onClick={() => test.mutate()}>
                        Send test
                      </Button>
                      <Button variant="ghost" size="sm" loading={rotate.isPending} onClick={() => rotate.mutate()}>
                        Rotate secret
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove.mutate()}>
                        <Link2Off /> Remove
                      </Button>
                    </>
                  )}
                </div>
              )}
              {blocked && (
                <div className="mt-4">
                  <Tooltip content="Not available in this build. This integration can't be enabled without platform credentials and approval.">
                    <span>
                      <Button variant="secondary" size="sm" disabled>
                        Connect
                      </Button>
                    </span>
                  </Tooltip>
                </div>
              )}
            </Panel>
          );
        })}
      </div>
      <WebhookDialog open={open} onOpenChange={setOpen} current={items?.find((i) => i.provider === "webhook")} onSecret={setSecret} />
      <Dialog open={!!secret} onOpenChange={(o) => !o && setSecret(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Signing secret</DialogTitle>
            <DialogDescription>Copy it now — it is shown only once. Use it to verify the X-ClipForge-Signature HMAC-SHA256 header.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 p-3">
              <code className="min-w-0 flex-1 break-all font-mono text-xs">{secret}</code>
              <Button variant="secondary" size="icon-sm" aria-label="Copy secret" onClick={() => navigator.clipboard.writeText(secret ?? "").then(() => toast.success("Copied"))}>
                <Copy />
              </Button>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="primary" onClick={() => setSecret(null)}>
              <Check /> I&apos;ve saved it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function WebhookDialog({ open, onOpenChange, current, onSecret }: { open: boolean; onOpenChange: (o: boolean) => void; current?: Integration; onSecret: (s: string | null) => void }) {
  const [url, setUrl] = useState("");
  const save = useWsMutation<void, Integration>((w) => api.put(`/workspaces/${w}/integrations/webhook`, { endpoint_url: url.trim(), display_name: "Webhook", enabled: true }), {
    success: "Webhook saved",
    invalidate: [["integrations"]],
    onSuccess: (i) => {
      onOpenChange(false);
      if (i.signing_secret) onSecret(i.signing_secret);
    },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => (o && setUrl(current?.endpoint_url ?? ""), onOpenChange(o))}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Signed webhook</DialogTitle>
          <DialogDescription>After you distribute an approved export, CLIPFORGE POSTs JSON with a 24-hour download link. HTTPS is required in production; private addresses are blocked in production.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Endpoint URL" htmlFor="wh-url">
            <Input id="wh-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/clipforge" autoFocus />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={url.trim().length < 8} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================ delivery log */
function DeliveryLog({ records, loading, error, refetch, wid }: { records?: DistributionRecord[]; loading: boolean; error: unknown; refetch: () => void; wid: string }) {
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (loading) return <SkeletonRows />;
  if (!records?.length) return <EmptyState icon={Send} title="No deliveries yet" description="Approved exports you distribute are logged here, with the territory and rights outcome." />;
  return (
    <Panel>
      <ul className="divide-y divide-border">
        {records.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <span className="grid size-8 place-items-center rounded-lg border border-border bg-surface-2">{r.channel === "package" ? <Package className="size-4 text-muted" /> : <Webhook className="size-4 text-muted" />}</span>
            <div className="min-w-0 flex-1 basis-56">
              <div className="truncate text-[13.5px] font-medium">{r.clip_title}</div>
              <div className="truncate text-xs text-muted">
                {r.project_name} · {r.channel} → {r.target_territory === "WORLDWIDE" ? "Worldwide" : r.target_territory} · {r.created_by_name} · {formatDateTime(r.created_at)}
              </div>
              {r.detail && <div className={cn("truncate text-xs", r.status === "recall_required" || r.status === "failed" ? "text-danger" : "text-subtle")}>{r.detail}</div>}
            </div>
            <StatusBadge map={DISTRIBUTION_STATUS} value={r.status} />
            {r.channel === "package" && r.status === "delivered" && (
              <Button asChild variant="secondary" size="sm">
                <a href={`/api/workspaces/${wid}/distribution/records/${r.id}/package`}>
                  <Download /> ZIP
                </a>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <DistributionPage />
    </Suspense>
  );
}
