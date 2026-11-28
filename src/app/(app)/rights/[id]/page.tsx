"use client";

import { useQuery } from "@tanstack/react-query";
import { Ban, CheckCheck, Download, FilePlus2, Link2, Lock, Pencil, Send, Trash2, Unlink, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useConfirm } from "@/components/app/confirm";
import { LicenceDialog } from "@/components/app/licence-form";
import { EmptyState, ErrorState, KeyValue, PageHeader, PageSkeleton, Panel, PanelHeader, useCrumb } from "@/components/app/page-bits";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { LICENCE_STATUS, LICENCE_TYPES, labelForUse } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Asset, Country, LicenceDetail } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDateTime, humanize, relativeTime } from "@/lib/utils";

export default function LicenceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { can, wid } = useSession();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const q = useWsQuery<LicenceDetail>(["licence", id], `/licences/${id}`);
  const countries = useQuery({ queryKey: ["countries"], queryFn: () => api.get<Country[]>("/reference/countries"), staleTime: Infinity });
  const l = q.data;
  useCrumb(l?.reference);
  const inv = [["licence", id], ["licences"], ["rights"], ["dashboard"], ["media"], ["exports"]];

  const submit = useWsMutation<void, LicenceDetail>((w) => api.post(`/workspaces/${w}/licences/${id}/submit`), { success: "Submitted for approval", invalidate: inv });
  const approve = useWsMutation<string, LicenceDetail>((w, comment) => api.post(`/workspaces/${w}/licences/${id}/approve`, { comment }), { success: "Licence approved and active", invalidate: inv });
  const reject = useWsMutation<string, LicenceDetail>((w, comment) => api.post(`/workspaces/${w}/licences/${id}/reject`, { comment }), { success: "Licence rejected", invalidate: inv });
  const revoke = useWsMutation<string, { assets_suspended: number; exports_invalidated: number }>((w, reason) => api.post(`/workspaces/${w}/licences/${id}/revoke`, { reason }), {
    success: (r) => `Licence revoked · ${r.assets_suspended} asset(s) suspended · ${r.exports_invalidated} export(s) invalidated`,
    invalidate: inv,
  });
  const unlink = useWsMutation<string, LicenceDetail>((w, aid) => api.del(`/workspaces/${w}/licences/${id}/assets/${aid}`), { success: "Asset unlinked", invalidate: inv });
  const delEvidence = useWsMutation<string>((w, eid) => api.del(`/workspaces/${w}/evidence/${eid}`), { success: "Evidence removed", invalidate: inv });

  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} title="Licence unavailable" />;
  if (!l) return <PageSkeleton />;
  const names = new Map(countries.data?.map((c) => [c.code, c.name]));
  const revoked = l.status === "revoked";
  const canEditNow = can("rights:write") && !revoked;

  return (
    <>
      <PageHeader
        eyebrow={LICENCE_TYPES.find((t) => t.value === l.licence_type)?.label}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono">{l.reference}</span>
            <StatusBadge map={LICENCE_STATUS} value={l.status} />
          </span>
        }
        description={l.title}
        actions={
          <>
            {canEditNow && (l.status === "draft" || l.status === "rejected") && (
              <Button variant="primary" loading={submit.isPending} onClick={() => submit.mutate()}>
                <Send /> Submit for approval
              </Button>
            )}
            {can("rights:approve") && l.status === "pending_review" && (
              <>
                <Button
                  variant="danger"
                  onClick={async () => {
                    const r = await confirm({ title: "Reject this licence?", description: "The submitter will be told why.", reasonLabel: "Reason", confirmLabel: "Reject licence", tone: "danger" });
                    if (r.confirmed) reject.mutate(r.reason);
                  }}
                >
                  <XCircle /> Reject
                </Button>
                <Button
                  variant="primary"
                  loading={approve.isPending}
                  onClick={async () => {
                    const r = await confirm({ title: `Approve ${l.reference}?`, description: "Once active, exports and distribution can rely on this licence within its scope.", reasonLabel: "Note (optional)", reasonRequired: false, confirmLabel: "Approve" });
                    if (r.confirmed) approve.mutate(r.reason);
                  }}
                >
                  <CheckCheck /> Approve
                </Button>
              </>
            )}
            {canEditNow && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {can("rights:revoke") && !revoked && l.status !== "draft" && (
              <Button
                variant="danger"
                onClick={async () => {
                  const r = await confirm({
                    title: `Revoke ${l.reference}?`,
                    description: (
                      <>
                        Assets covered <b>only</b> by this licence will be suspended (no playback, processing or exports), and {l.dependent_exports} live export{l.dependent_exports === 1 ? "" : "s"} that rely on it will be invalidated. Delivered packages are flagged for takedown. This cannot be undone — create a new licence to restore access.
                      </>
                    ),
                    reasonLabel: "Reason for revocation",
                    confirmLabel: "Revoke licence",
                    tone: "danger",
                  });
                  if (r.confirmed) revoke.mutate(r.reason);
                }}
              >
                <Ban /> Revoke
              </Button>
            )}
          </>
        }
      />

      {revoked && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-danger/30 bg-danger/[0.07] p-4 text-[13.5px]">
          <Lock className="mt-0.5 size-5 shrink-0 text-danger" />
          <div>
            <div className="font-medium">Revoked {formatDateTime(l.revoked_at)}</div>
            <div className="text-muted">{l.revocation_reason}</div>
          </div>
        </div>
      )}
      {l.status === "rejected" && (
        <div className="mb-5 rounded-xl border border-danger/30 bg-danger/[0.07] p-4 text-[13.5px]">
          This licence was rejected. Address the feedback in the timeline, edit it and resubmit.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel>
            <PanelHeader title="Scope" description="What this licence permits. Every export is checked against all of it." />
            <div className="grid gap-x-8 p-5 md:grid-cols-2">
              <dl className="divide-y divide-border">
                <KeyValue label="Rights holder">{l.rights_holder_name ?? "—"}</KeyValue>
                <KeyValue label="Distributor">{l.distributor_name ?? "—"}</KeyValue>
                <KeyValue label="Term">
                  {l.valid_from ? formatDate(l.valid_from) : "From signing"} → {l.valid_to ? formatDate(l.valid_to) : "perpetual"}
                  {l.days_to_expiry != null && l.status === "active" && <span className={cn("block text-xs", l.days_to_expiry <= 30 ? "text-warning" : "text-muted")}>{l.days_to_expiry >= 0 ? `${l.days_to_expiry} days remaining` : "past expiry"}</span>}
                </KeyValue>
                <KeyValue label="Derivative rights">{l.derivative_rights ? <Badge tone="success">Granted</Badge> : <Badge tone="danger">Not granted</Badge>}</KeyValue>
                <KeyValue label="Max clip length">{l.max_clip_duration_s ? `${l.max_clip_duration_s}s` : "No limit"}</KeyValue>
                <KeyValue label="Attribution">{l.attribution_required ? l.attribution_text || "Required" : "Not required"}</KeyValue>
              </dl>
              <div className="space-y-4 pt-3 md:pt-1">
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">Permitted uses</div>
                  <div className="flex flex-wrap gap-1.5">
                    {l.permitted_uses.length ? l.permitted_uses.map((u) => <Badge key={u} tone="accent">{labelForUse(u)}</Badge>) : <span className="text-sm text-subtle">None</span>}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">{l.worldwide ? "Territories: worldwide, except" : "Licensed territories"}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {l.worldwide && l.territories.length === 0 && <Badge tone="blue">Worldwide</Badge>}
                    {l.territories.map((t) => (
                      <Badge key={t.country_code} tone={t.mode === "exclude" ? "danger" : "neutral"}>
                        {names.get(t.country_code) ?? t.country_code}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            {l.terms_notes && <p className="border-t border-border px-5 py-4 text-[13px] text-muted">{l.terms_notes}</p>}
          </Panel>

          <Panel>
            <PanelHeader
              title="Covered media"
              actions={canEditNow && (
                <Button variant="secondary" size="sm" onClick={() => setLinkOpen(true)}>
                  <Link2 /> Link media
                </Button>
              )}
            />
            {l.assets.length === 0 ? (
              <EmptyState compact icon={Link2} title="No media linked" description="Link the assets this licence covers." className="m-4 border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {l.assets.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <Link href={`/media/${a.id}`} className="min-w-0 flex-1 truncate text-[13.5px] font-medium hover:text-accent-strong">
                      {a.title}
                    </Link>
                    {a.access_state !== "active" && <Badge tone="danger">{a.access_state}</Badge>}
                    {canEditNow && (
                      <Button variant="ghost" size="icon-sm" aria-label={`Unlink ${a.title}`} onClick={() => unlink.mutate(a.id)}>
                        <Unlink />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Evidence"
              description="Contracts, invoices, emails and releases that substantiate this licence. Files are checksummed."
              actions={can("rights:write") && !revoked && (
                <Button variant="secondary" size="sm" onClick={() => setEvidenceOpen(true)}>
                  <FilePlus2 /> Add evidence
                </Button>
              )}
            />
            {l.evidence.length === 0 ? (
              <EmptyState compact icon={FilePlus2} title="No evidence attached" description={l.licence_type === "owned" ? "Optional for owned content." : "Third-party licences need at least one record before they can be submitted."} className="m-4 border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {l.evidence.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                    <Badge>{humanize(e.kind)}</Badge>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{e.title}</div>
                      <div className="truncate text-xs text-muted">
                        {e.original_filename ? `${e.original_filename} · ${formatBytes(e.size_bytes)} · ` : "Note only · "}
                        {e.uploaded_by_name} · {relativeTime(e.created_at)}
                      </div>
                      {e.sha256 && <div className="truncate font-mono text-[11px] text-subtle">sha256 {e.sha256.slice(0, 20)}…</div>}
                    </div>
                    {e.has_file && (
                      <Button asChild variant="ghost" size="icon-sm" aria-label="Download evidence">
                        <a href={`/api/workspaces/${wid}/evidence/${e.id}/download`}>
                          <Download />
                        </a>
                      </Button>
                    )}
                    {can("rights:write") && !revoked && (
                      <Button variant="ghost" size="icon-sm" aria-label="Remove evidence" onClick={() => delEvidence.mutate(e.id)}>
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel>
            <PanelHeader title="Approval timeline" />
            <ol className="space-y-0 p-5">
              {l.events.map((ev, i) => (
                <li key={ev.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < l.events.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-border" aria-hidden />}
                  <span className={cn("relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-background", ev.action === "revoked" || ev.action === "rejected" ? "bg-danger" : ev.action === "approved" ? "bg-success" : "bg-accent")} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium capitalize">{ev.action}</div>
                    <div className="text-xs text-muted">
                      {ev.actor_name} · {formatDateTime(ev.created_at)}
                    </div>
                    {ev.comment && <p className="mt-1 text-[13px] text-muted">“{ev.comment}”</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel className="p-5">
            <dl className="divide-y divide-border">
              <KeyValue label="Created by">{l.created_by_name ?? "—"}</KeyValue>
              <KeyValue label="Created">{formatDate(l.created_at)}</KeyValue>
              <KeyValue label="Approved by">{l.approved_by_name ?? "—"}</KeyValue>
              <KeyValue label="Live exports using it">{l.dependent_exports}</KeyValue>
            </dl>
          </Panel>
        </aside>
      </div>

      <LicenceDialog open={editing} onOpenChange={setEditing} licence={l} />
      <EvidenceDialog open={evidenceOpen} onOpenChange={setEvidenceOpen} licenceId={l.id} />
      <LinkDialog open={linkOpen} onOpenChange={setLinkOpen} licence={l} />
    </>
  );
}

function EvidenceDialog({ open, onOpenChange, licenceId }: { open: boolean; onOpenChange: (o: boolean) => void; licenceId: string }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("contract");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const add = useWsMutation<void>(
    (wid) => {
      const fd = new FormData();
      fd.set("title", title.trim());
      fd.set("kind", kind);
      fd.set("notes", notes);
      if (file) fd.set("file", file);
      return api.upload(`/workspaces/${wid}/licences/${licenceId}/evidence`, fd);
    },
    {
      success: "Evidence added",
      invalidate: [["licence", licenceId], ["licences"]],
      onSuccess: () => {
        onOpenChange(false);
        setTitle("");
        setNotes("");
        setFile(null);
      },
    },
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Add evidence</DialogTitle>
          <DialogDescription>PDF, image, text, email or Word file up to 25 MB. A SHA-256 checksum is recorded.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label="Title" htmlFor="ev-title">
            <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Signed licence agreement" autoFocus />
          </Field>
          <Field label="Kind" htmlFor="ev-kind">
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger id="ev-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["contract", "invoice", "email", "release", "other"].map((k) => (
                  <SelectItem key={k} value={k}>
                    {humanize(k)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="File" htmlFor="ev-file" optional>
            <Input id="ev-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.eml,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Notes" htmlFor="ev-notes" optional>
            <Textarea id="ev-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={title.trim().length < 2} loading={add.isPending} onClick={() => add.mutate()}>
            Add evidence
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkDialog({ open, onOpenChange, licence }: { open: boolean; onOpenChange: (o: boolean) => void; licence: LicenceDetail }) {
  const assets = useWsQuery<Asset[]>(["media", "link"], open ? "/media" : null);
  const [picked, setPicked] = useState<string[]>([]);
  const linked = new Set(licence.assets.map((a) => a.id));
  const candidates = assets.data?.filter((a) => !linked.has(a.id)) ?? [];
  const save = useWsMutation<void>((wid) => api.put(`/workspaces/${wid}/licences/${licence.id}/assets`, { asset_ids: picked }), {
    success: "Media linked",
    invalidate: [["licence", licence.id], ["licences"], ["media"], ["rights"]],
    onSuccess: () => (onOpenChange(false), setPicked([])),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Link media to {licence.reference}</DialogTitle>
          <DialogDescription>Linked assets can use this licence when exports are checked.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">All media in this workspace is already linked.</p>
          ) : (
            <div className="space-y-1">
              {candidates.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-[13px] hover:bg-surface-2">
                  <Checkbox checked={picked.includes(a.id)} onCheckedChange={(c) => setPicked((p) => (c === true ? [...p, a.id] : p.filter((x) => x !== a.id)))} aria-label={a.title} />
                  <span className="min-w-0 flex-1 truncate">{a.title}</span>
                  <span className="text-xs text-subtle">{a.project_name}</span>
                </label>
              ))}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!picked.length} loading={save.isPending} onClick={() => save.mutate()}>
            Link {picked.length || ""} item{picked.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
