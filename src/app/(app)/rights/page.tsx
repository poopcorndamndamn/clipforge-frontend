"use client";

import { Building2, Pencil, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useConfirm } from "@/components/app/confirm";
import { LicenceDialog } from "@/components/app/licence-form";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, SkeletonRows } from "@/components/app/page-bits";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { LICENCE_STATUS, LICENCE_TYPES } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Distributor, Licence, RightsHolder, RightsOverview } from "@/lib/types";
import { cn, formatDate, pluralize } from "@/lib/utils";

type Party = { id?: string; name: string; contact_email: string; notes: string; kind?: string; website?: string };

function RightsPage() {
  const { can } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const canWrite = can("rights:write");
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const presetAsset = params.get("asset") ?? undefined;

  useEffect(() => {
    if (params.get("new") === "1" && canWrite) setCreating(true);
  }, [params, canWrite]);

  const qs = new URLSearchParams();
  if (q.trim()) qs.set("q", q.trim());
  if (status === "expiring") qs.set("expiring_within_days", "30");
  else if (status !== "all") qs.set("status", status);
  if (presetAsset && params.get("new") !== "1") qs.set("asset_id", presetAsset);

  const overview = useWsQuery<RightsOverview>(["rights", "overview"], "/rights/overview", { refetchInterval: 15_000 });
  const licences = useWsQuery<Licence[]>(["licences", qs.toString()], `/licences?${qs}`);
  const holders = useWsQuery<RightsHolder[]>(["holders"], "/rights-holders");
  const distributors = useWsQuery<Distributor[]>(["distributors"], "/distributors");
  const o = overview.data;

  return (
    <>
      <PageHeader
        title="Rights & Licences"
        description="Every clip is bound to a rights record. Scope, territory, expiry and permitted use are enforced before export, approval, download and distribution."
        actions={
          canWrite && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus /> New licence
            </Button>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Active", o?.active, "", "active"],
          ["Pending approval", o?.pending_review, "warning", "pending_review"],
          ["Expiring ≤30 days", o?.expiring_30d, "warning", "expiring"],
          ["Expired", o?.expired, "danger", "expired"],
          ["Revoked", o?.revoked, "danger", "revoked"],
          ["Suspended assets", o?.suspended_assets, "danger", ""],
        ].map(([label, n, tone, filter]) => (
          <button
            key={label as string}
            disabled={!filter}
            onClick={() => setStatus(filter as string)}
            className={cn("bg-surface px-4 py-3.5 text-left transition-colors", filter && "hover:bg-surface-2", status === filter && filter && "bg-surface-2")}
          >
            <div className="text-xs text-muted">{label as string}</div>
            <div className={cn("tabular mt-1 text-xl font-semibold", Number(n) > 0 && tone === "danger" && "text-danger", Number(n) > 0 && tone === "warning" && "text-warning")}>{n ?? "–"}</div>
          </button>
        ))}
      </div>
      {!!o?.assets_without_rights && (
        <div className="mb-5 rounded-xl border border-warning/30 bg-warning/[0.07] px-4 py-3 text-[13px]">
          <b>{pluralize(o.assets_without_rights, "asset")}</b> {o.assets_without_rights === 1 ? "has" : "have"} no rights record and can&apos;t be processed.{" "}
          <Link href="/media" className="font-medium underline">
            Open media library
          </Link>
        </div>
      )}

      <Tabs defaultValue="licences">
        <TabsList>
          <TabsTrigger value="licences">Licences</TabsTrigger>
          <TabsTrigger value="holders">
            Rights holders <Badge>{holders.data?.length ?? 0}</Badge>
          </TabsTrigger>
          <TabsTrigger value="distributors">
            Distributors <Badge>{distributors.data?.length ?? 0}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="licences">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Search licences" placeholder="Search reference or title" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-48" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="pending_review">Pending approval</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="expiring">Expiring ≤30 days</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="revoked">Revoked</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            {presetAsset && params.get("new") !== "1" && (
              <Button variant="ghost" size="sm" onClick={() => router.replace("/rights")}>
                Clear media filter
              </Button>
            )}
          </div>
          {licences.error ? (
            <ErrorState error={licences.error} onRetry={licences.refetch} />
          ) : licences.isLoading ? (
            <SkeletonRows />
          ) : !licences.data?.length ? (
            <EmptyState
              icon={ShieldCheck}
              title="No licences found"
              description="Create a rights record for ownership or a third-party licence. Every clip links back to one."
              action={canWrite ? <Button variant="primary" onClick={() => setCreating(true)}><Plus /> New licence</Button> : undefined}
            />
          ) : (
            <Panel className="overflow-hidden">
              <div className="hidden grid-cols-[1.1fr_2fr_1.2fr_1fr_1fr_1fr] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-subtle lg:grid">
                <span>Reference</span>
                <span>Licence</span>
                <span>Holder · Distributor</span>
                <span>Term</span>
                <span>Coverage</span>
                <span className="text-right">Status</span>
              </div>
              <ul className="divide-y divide-border">
                {licences.data.map((l) => (
                  <li key={l.id}>
                    <Link href={`/rights/${l.id}`} className="grid items-center gap-x-4 gap-y-1 px-5 py-3.5 transition-colors hover:bg-surface-2/50 lg:grid-cols-[1.1fr_2fr_1.2fr_1fr_1fr_1fr]">
                      <span className="font-mono text-[13px] font-medium">{l.reference}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px]">{l.title}</span>
                        <span className="block truncate text-xs text-muted">{LICENCE_TYPES.find((t) => t.value === l.licence_type)?.label} · {pluralize(l.assets.length, "asset")}</span>
                      </span>
                      <span className="min-w-0 truncate text-[13px] text-muted">{[l.rights_holder_name, l.distributor_name].filter(Boolean).join(" · ") || "—"}</span>
                      <span className="text-[13px]">
                        {l.valid_to ? (
                          <span className={cn(l.days_to_expiry != null && l.days_to_expiry <= 30 && l.status === "active" && "font-medium text-warning")}>
                            {l.status === "expired" ? "Expired " : "to "}
                            {formatDate(l.valid_to, { month: "short", day: "numeric", year: "numeric" })}
                          </span>
                        ) : (
                          <span className="text-muted">Perpetual</span>
                        )}
                      </span>
                      <span className="text-[13px] text-muted">{l.worldwide ? (l.territories.length ? `Worldwide −${l.territories.length}` : "Worldwide") : pluralize(l.territories.length, "territory", "territories")}</span>
                      <span className="lg:text-right">
                        <StatusBadge map={LICENCE_STATUS} value={l.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </TabsContent>

        <TabsContent value="holders">
          <PartyList kind="holder" items={holders.data} loading={holders.isLoading} error={holders.error} canWrite={canWrite} refetch={holders.refetch} />
        </TabsContent>
        <TabsContent value="distributors">
          <PartyList kind="distributor" items={distributors.data} loading={distributors.isLoading} error={distributors.error} canWrite={canWrite} refetch={distributors.refetch} />
        </TabsContent>
      </Tabs>

      <LicenceDialog
        open={creating}
        onOpenChange={(o) => {
          setCreating(o);
          if (!o && params.get("new")) router.replace("/rights");
        }}
        presetAssetId={presetAsset}
        onSaved={(id) => router.push(`/rights/${id}`)}
      />
    </>
  );
}

function PartyList({
  kind,
  items,
  loading,
  error,
  canWrite,
  refetch,
}: {
  kind: "holder" | "distributor";
  items?: (RightsHolder | Distributor)[];
  loading: boolean;
  error: unknown;
  canWrite: boolean;
  refetch: () => void;
}) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Party | null>(null);
  const base = kind === "holder" ? "rights-holders" : "distributors";
  const label = kind === "holder" ? "rights holder" : "distributor";
  const remove = useWsMutation<string>((wid, id) => api.del(`/workspaces/${wid}/${base}/${id}`), { success: `Removed ${label}`, invalidate: [[kind === "holder" ? "holders" : "distributors"]] });

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] text-muted">{kind === "holder" ? "People and companies who own the underlying rights." : "Distributors, aggregators and agencies who license content to you."}</p>
        {canWrite && (
          <Button variant="secondary" onClick={() => setEditing({ name: "", contact_email: "", notes: "", kind: "company", website: "" })}>
            <Plus /> Add {label}
          </Button>
        )}
      </div>
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading ? (
        <SkeletonRows rows={3} />
      ) : !items?.length ? (
        <EmptyState icon={Building2} title={`No ${label}s yet`} description={`Add ${label}s so licences can name who granted the rights.`} />
      ) : (
        <Panel>
          <ul className="divide-y divide-border">
            {items.map((p) => (
              <li key={p.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-muted">
                  <Building2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-medium">{p.name}</div>
                  <div className="truncate text-xs text-muted">{p.contact_email || "No contact"}{"website" in p && p.website ? ` · ${p.website}` : ""}</div>
                </div>
                <Badge>{pluralize(p.licence_count, "licence")}</Badge>
                {canWrite && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${p.name}`} onClick={() => setEditing({ id: p.id, name: p.name, contact_email: p.contact_email, notes: p.notes, kind: "kind" in p ? p.kind : undefined, website: "website" in p ? p.website : "" })}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${p.name}`}
                      onClick={async () => {
                        const r = await confirm({ title: `Remove ${p.name}?`, description: p.licence_count ? "It is referenced by licences, so removal will be refused." : undefined, confirmLabel: "Remove", tone: "danger" });
                        if (r.confirmed) remove.mutate(p.id);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <PartyDialog kind={kind} party={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function PartyDialog({ kind, party, onClose }: { kind: "holder" | "distributor"; party: Party | null; onClose: () => void }) {
  const [v, setV] = useState<Party>({ name: "", contact_email: "", notes: "" });
  useEffect(() => {
    if (party) setV(party);
  }, [party]);
  const base = kind === "holder" ? "rights-holders" : "distributors";
  const save = useWsMutation<Party>(
    (wid, p) => {
      const body = kind === "holder" ? { name: p.name, kind: p.kind ?? "company", contact_email: p.contact_email, notes: p.notes } : { name: p.name, contact_email: p.contact_email, website: p.website ?? "", notes: p.notes };
      return p.id ? api.patch(`/workspaces/${wid}/${base}/${p.id}`, body) : api.post(`/workspaces/${wid}/${base}`, body);
    },
    { success: "Saved", invalidate: [[kind === "holder" ? "holders" : "distributors"]], onSuccess: onClose },
  );
  return (
    <Dialog open={!!party} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(v);
          }}
        >
          <DialogHeader>
            <DialogTitle>{v.id ? "Edit" : "Add"} {kind === "holder" ? "rights holder" : "distributor"}</DialogTitle>
            <DialogDescription>Used on licences to record who granted the rights.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Name" htmlFor="pt-name">
              <Input id="pt-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} minLength={2} required autoFocus />
            </Field>
            {kind === "holder" && (
              <Field label="Type" htmlFor="pt-kind">
                <Select value={v.kind ?? "company"} onValueChange={(k) => setV({ ...v, kind: k })}>
                  <SelectTrigger id="pt-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="company">Company</SelectItem>
                    <SelectItem value="person">Person</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field label="Contact email" htmlFor="pt-email" optional>
              <Input id="pt-email" type="email" value={v.contact_email} onChange={(e) => setV({ ...v, contact_email: e.target.value })} />
            </Field>
            {kind === "distributor" && (
              <Field label="Website" htmlFor="pt-web" optional>
                <Input id="pt-web" value={v.website ?? ""} onChange={(e) => setV({ ...v, website: e.target.value })} placeholder="https://" />
              </Field>
            )}
            <Field label="Notes" htmlFor="pt-notes" optional>
              <Textarea id="pt-notes" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <RightsPage />
    </Suspense>
  );
}
