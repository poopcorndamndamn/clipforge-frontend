"use client";

import { ArrowRight, CheckCircle2, FolderPlus, Gauge, ShieldAlert, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StackedBars } from "@/components/app/charts";
import { EmptyState, ErrorState, PageHeader, Panel, PanelHeader, Skeleton, Stat } from "@/components/app/page-bits";
import { ProjectDialog } from "@/components/app/project-dialog";
import { UploadDialog } from "@/components/app/upload-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { PROJECT_STATUS, labelForUse } from "@/lib/constants";
import { useSession, useWsQuery } from "@/lib/session";
import type { Dashboard } from "@/lib/types";
import { cn, formatBytes, formatDate, formatNumber, relativeTime } from "@/lib/utils";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function OverviewPage() {
  const { user, can, workspace } = useSession();
  const { data, error, isLoading, refetch } = useWsQuery<Dashboard>(["dashboard"], "/dashboard", { refetchInterval: 8000 });
  const [newProject, setNewProject] = useState(false);
  const [upload, setUpload] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow={workspace.name}
        title={`${greeting()}, ${user.name.split(" ")[0]}`}
        description="Here's what needs your attention across processing, approvals and rights."
        actions={
          <>
            {can("project:write") && (
              <Button variant="secondary" onClick={() => setNewProject(true)}>
                <FolderPlus /> New project
              </Button>
            )}
            {can("media:write") && (
              <Button variant="primary" onClick={() => setUpload(true)}>
                <Upload /> Upload media
              </Button>
            )}
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 lg:col-span-8" />
          <Skeleton className="h-80 lg:col-span-4" />
          <Skeleton className="h-64 lg:col-span-5" />
          <Skeleton className="h-64 lg:col-span-4" />
          <Skeleton className="h-64 lg:col-span-3" />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Processing activity ------------------------------------------------ */}
          <Panel className="lg:col-span-8">
            <PanelHeader title="Processing activity" description="Jobs finished in the last 14 days" actions={<Button asChild variant="ghost" size="sm"><Link href="/media?tab=jobs">All jobs <ArrowRight /></Link></Button>} />
            <div className="grid gap-6 p-5 sm:grid-cols-4">
              <Stat label="Source assets" value={data.counts.assets} />
              <Stat label="Clips in progress" value={data.counts.clips} />
              <Stat label="Suggested moments" value={data.counts.suggested_moments} sub="awaiting review" />
              <Stat label="Approved exports" value={data.counts.exports_approved} tone="success" />
            </div>
            <div className="px-5 pb-5">
              <StackedBars ariaLabel="Jobs completed per day for the last 14 days" data={data.processing_activity.map((d) => ({ label: d.date.slice(8), a: d.succeeded, b: d.failed }))} />
            </div>
            {data.active_jobs.length > 0 && (
              <ul className="divide-y divide-border border-t border-border">
                {data.active_jobs.map((j) => (
                  <li key={j.id} className="flex items-center gap-4 px-5 py-3">
                    <StatusBadge map={{ queued: { label: "Queued", tone: "neutral" }, running: { label: "Running", tone: "blue" } }} value={j.status} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{j.asset_title ?? (j.kind === "render_export" ? "Export render" : "Job")}</div>
                      <div className="truncate text-xs text-muted">{j.stage}</div>
                    </div>
                    <div className="w-32">
                      <Progress value={j.progress} tone="blue" />
                    </div>
                    <span className="tabular w-10 text-right text-xs text-muted">{Math.round(j.progress * 100)}%</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Rights alerts ------------------------------------------------------- */}
          <Panel className="lg:col-span-4">
            <PanelHeader title="Rights alerts" actions={data.rights_alerts.length > 0 ? <Badge tone="danger">{data.rights_alerts.length}</Badge> : undefined} />
            {data.rights_alerts.length === 0 ? (
              <EmptyState compact icon={CheckCircle2} title="No rights issues" description="Nothing is expiring in the next 30 days and no licences were revoked." className="m-4 border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {data.rights_alerts.map((a) => (
                  <li key={a.href + a.title}>
                    <Link href={a.href} className="flex gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                      <ShieldAlert className={cn("mt-0.5 size-4 shrink-0", a.severity === "critical" ? "text-danger" : "text-warning")} />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium">{a.title}</span>
                        <span className="block truncate text-xs text-muted">{a.detail}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {data.counts.suspended_assets > 0 && (
              <div className="border-t border-border px-5 py-3 text-xs text-muted">
                <span className="font-medium text-danger">{data.counts.suspended_assets}</span> asset{data.counts.suspended_assets > 1 ? "s are" : " is"} suspended and cannot be processed or exported.
              </div>
            )}
          </Panel>

          {/* Pending approvals ---------------------------------------------------- */}
          <Panel className="lg:col-span-5">
            <PanelHeader title="Pending approvals" description="Nothing is released without a rights-approved decision" />
            {data.pending_exports.length + data.pending_licences.length === 0 ? (
              <EmptyState compact icon={CheckCircle2} title="Approval queue is clear" className="m-4 border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {data.pending_exports.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{e.clip_title}</div>
                      <div className="truncate text-xs text-muted">
                        Export · {labelForUse(e.intended_use)} · {e.target_territory === "WORLDWIDE" ? "Worldwide" : e.target_territory}
                      </div>
                    </div>
                    <Badge tone={e.rights_check?.allowed ? "success" : "danger"} dot>
                      {e.rights_check?.allowed ? "Rights OK" : "Blocked"}
                    </Badge>
                    <Button asChild variant="secondary" size="sm">
                      <Link href={`/distribution?export=${e.id}`}>Review</Link>
                    </Button>
                  </li>
                ))}
                {data.pending_licences.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{l.reference}</div>
                      <div className="truncate text-xs text-muted">Licence · {l.title}</div>
                    </div>
                    <Badge tone="warning" dot>
                      Awaiting
                    </Badge>
                    <Button asChild variant="secondary" size="sm">
                      <Link href={`/rights/${l.id}`}>Review</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Recent projects ------------------------------------------------------ */}
          <Panel className="lg:col-span-4">
            <PanelHeader title="Recent projects" actions={<Button asChild variant="ghost" size="sm"><Link href="/projects">View all</Link></Button>} />
            {data.recent_projects.length === 0 ? (
              <EmptyState compact icon={FolderPlus} title="No projects yet" description="Create one to start organising media." className="m-4 border-0" action={can("project:write") ? <Button variant="primary" size="sm" onClick={() => setNewProject(true)}>New project</Button> : undefined} />
            ) : (
              <ul className="divide-y divide-border">
                {data.recent_projects.map((p) => (
                  <li key={p.id}>
                    <Link href={`/projects/${p.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium">{p.name}</div>
                        <div className="truncate text-xs text-muted">
                          {p.client_name || "No client"} · {p.asset_count} asset{p.asset_count === 1 ? "" : "s"} · {p.clip_count} clip{p.clip_count === 1 ? "" : "s"}
                        </div>
                      </div>
                      <div className="text-right">
                        <StatusBadge map={PROJECT_STATUS} value={p.status} />
                        <div className="mt-1 text-[11px] text-subtle">{relativeTime(p.updated_at)}</div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Usage ------------------------------------------------------------------ */}
          <Panel className="lg:col-span-3">
            <PanelHeader title="Usage this month" actions={<Gauge className="size-4 text-subtle" />} />
            <div className="space-y-5 p-5">
              <Meter label="Storage" value={data.usage.storage_bytes / 1024 ** 3} max={data.usage.storage_quota_gb} text={`${formatBytes(data.usage.storage_bytes)} of ${data.usage.storage_quota_gb} GB`} />
              <Meter label="Processing" value={data.usage.processing_minutes} max={data.usage.processing_quota_minutes} text={`${formatNumber(data.usage.processing_minutes)} of ${data.usage.processing_quota_minutes} min`} />
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="text-muted">Exports</span>
                <span className="tabular font-medium">{data.usage.exports_this_month}</span>
              </div>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="text-muted">Plan</span>
                <span className="font-medium capitalize">{data.usage.plan}</span>
              </div>
              <p className="text-xs text-subtle">Updated {formatDate(new Date().toISOString())}</p>
            </div>
          </Panel>
        </div>
      )}

      <ProjectDialog open={newProject} onOpenChange={setNewProject} />
      <UploadDialog open={upload} onOpenChange={setUpload} />
    </>
  );
}

function Meter({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const ratio = max ? value / max : 0;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="tabular text-xs">{text}</span>
      </div>
      <Progress value={ratio} tone={ratio > 0.9 ? "danger" : "accent"} />
    </div>
  );
}
