"use client";

import { ArrowRight, Download, FolderPlus, Gauge, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StackedBars } from "@/components/app/charts";
import { EmptyState, ErrorState, PageHeader, Panel, PanelHeader, Skeleton, Stat } from "@/components/app/page-bits";
import { ProjectDialog } from "@/components/app/project-dialog";
import { UploadDialog } from "@/components/app/upload-dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { EXPORT_STATUS, PROJECT_STATUS } from "@/lib/constants";
import { useApiQuery, useSession } from "@/lib/session";
import type { Dashboard } from "@/lib/types";
import { formatBytes, formatNumber, relativeTime } from "@/lib/utils";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function OverviewPage() {
  const { user } = useSession();
  const { data, error, isLoading, refetch } = useApiQuery<Dashboard>(["dashboard"], "/dashboard", { refetchInterval: 8000 });
  const [newProject, setNewProject] = useState(false);
  const [upload, setUpload] = useState(false);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(" ")[0]}`}
        description="Your projects, what's processing right now, and the clips you've finished."
        actions={
          <>
            <Button variant="secondary" onClick={() => setNewProject(true)}>
              <FolderPlus /> New project
            </Button>
            <Button variant="primary" onClick={() => setUpload(true)}>
              <Upload /> Upload video
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-80 lg:col-span-8" />
          <Skeleton className="h-80 lg:col-span-4" />
          <Skeleton className="h-64 lg:col-span-6" />
          <Skeleton className="h-64 lg:col-span-3" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Processing activity ------------------------------------------------ */}
          <Panel className="lg:col-span-8">
            <PanelHeader title="Processing activity" description="Jobs finished in the last 14 days" actions={<Button asChild variant="ghost" size="sm"><Link href="/media?tab=jobs">All jobs <ArrowRight /></Link></Button>} />
            <div className="grid grid-cols-1 gap-6 p-5 sm:grid-cols-4">
              <Stat label="Source videos" value={data.counts.assets} />
              <Stat label="Clips in progress" value={data.counts.clips} />
              <Stat label="Suggested moments" value={data.counts.suggested_moments} sub="awaiting review" />
              <Stat label="Exports ready" value={data.counts.exports_ready} tone="success" />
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

          {/* Recent exports ------------------------------------------------------ */}
          <Panel className="lg:col-span-4">
            <PanelHeader title="Recent exports" actions={<Button asChild variant="ghost" size="sm"><Link href="/exports">View all</Link></Button>} />
            {data.recent_exports.length === 0 ? (
              <EmptyState compact icon={Download} title="No exports yet" description="Finished clips appear here, ready to download." className="m-4 border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {data.recent_exports.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{e.clip_title}</div>
                      <div className="truncate text-xs text-muted">
                        {e.width}×{e.height} · {relativeTime(e.created_at)}
                      </div>
                    </div>
                    {e.status === "ready" ? (
                      <Button asChild variant="secondary" size="sm">
                        <a href={`/api/exports/${e.id}/download`} download>
                          <Download /> MP4
                        </a>
                      </Button>
                    ) : (
                      <StatusBadge map={EXPORT_STATUS} value={e.status} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* Recent projects ------------------------------------------------------ */}
          <Panel className="lg:col-span-6">
            <PanelHeader title="Recent projects" actions={<Button asChild variant="ghost" size="sm"><Link href="/projects">View all</Link></Button>} />
            {data.recent_projects.length === 0 ? (
              <EmptyState compact icon={FolderPlus} title="No projects yet" description="Create one, upload a video, and let Hilitr find the best moments." className="m-4 border-0" action={<Button variant="primary" size="sm" onClick={() => setNewProject(true)}>New project</Button>} />
            ) : (
              <ul className="divide-y divide-border">
                {data.recent_projects.map((p) => (
                  <li key={p.id}>
                    <Link href={`/projects/${p.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium">{p.name}</div>
                        <div className="truncate text-xs text-muted">
                          {p.client_name || "No client"} · {p.asset_count} video{p.asset_count === 1 ? "" : "s"} · {p.clip_count} clip{p.clip_count === 1 ? "" : "s"}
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
          <Panel className="lg:col-span-6">
            <PanelHeader title="Usage this month" actions={<Gauge className="size-4 text-subtle" />} />
            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-3">
              <Stat label="Storage used" value={formatBytes(data.usage.storage_bytes)} />
              <Stat label="Video processed" value={`${formatNumber(data.usage.processing_minutes)} min`} />
              <Stat label="Exports" value={data.usage.exports_this_month} />
            </div>
          </Panel>
        </div>
      )}

      <ProjectDialog open={newProject} onOpenChange={setNewProject} />
      <UploadDialog open={upload} onOpenChange={setUpload} />
    </>
  );
}
