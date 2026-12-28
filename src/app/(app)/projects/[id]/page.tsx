"use client";

import { Archive, Clapperboard, Download, History, Library, MoreHorizontal, Pencil, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { AssetCard } from "@/components/app/asset-card";
import { useConfirm } from "@/components/app/confirm";
import { EmptyState, ErrorState, KeyValue, PageHeader, PageSkeleton, Panel, SkeletonRows, useCrumb } from "@/components/app/page-bits";
import { ProjectDialog } from "@/components/app/project-dialog";
import { internalPath } from "@/components/app/safe-links";
import { UploadDialog } from "@/components/app/upload-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { api, isNotFound } from "@/lib/api";
import { EXPORT_STATUS, PROJECT_STATUS } from "@/lib/constants";
import { forgetSource } from "@/lib/local/source";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { ActivityItem, Asset, Clip, Export, Project } from "@/lib/types";
import { cn, formatDate, formatDateTime, formatDuration, relativeTime } from "@/lib/utils";

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [upload, setUpload] = useState(false);
  const project = useApiQuery<Project>(["project", id], `/projects/${id}`);
  const assets = useApiQuery<Asset[]>(["media", "project", id], `/media?project_id=${id}`);
  const clips = useApiQuery<Clip[]>(["clips", "project", id], `/clips?project_id=${id}`);
  const exports_ = useApiQuery<Export[]>(["exports", "project", id], `/exports?project_id=${id}`);
  const activity = useApiQuery<ActivityItem[]>(["activity", id], `/projects/${id}/activity`);
  useCrumb(isNotFound(project.error) ? "Not found" : project.data?.name);

  const setStatus = useApiMutation<string, Project>((status) => api.patch(`/projects/${id}`, { status }), { success: "Project updated" });
  // The media list is paged, so every page is read before the delete: no video's kept copy on this device is left behind.
  const remove = useApiMutation<void, string[]>(
    async () => {
      const ids: string[] = [];
      const PAGE = 500;
      for (let offset = 0; ; offset += PAGE) {
        const page = await api.get<Asset[]>(`/media?project_id=${id}&limit=${PAGE}&offset=${offset}`);
        ids.push(...page.map((a) => a.id));
        if (page.length < PAGE) break;
      }
      await api.del(`/projects/${id}`);
      return ids;
    },
    {
      success: "Project deleted",
      onSuccess: (ids) => {
        for (const assetId of ids) void forgetSource(assetId).catch((e: unknown) => console.warn("Could not remove the kept copy of a deleted video", e));
        router.replace("/projects");
      },
    },
  );

  if (project.error) return <ErrorState error={project.error} onRetry={project.refetch} title="Project unavailable" back={{ href: "/projects", label: "Back to projects" }} />;
  if (!project.data) return <PageSkeleton />;
  const p = project.data;

  return (
    <>
      <PageHeader
        eyebrow={p.client_name || "Project"}
        title={p.name}
        description={p.description || undefined}
        actions={
          <>
            <StatusBadge map={PROJECT_STATUS} value={p.status} />
            {p.status !== "archived" && (
              <Button variant="primary" onClick={() => setUpload(true)}>
                <Upload /> Upload video
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="Project actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Edit details
                </DropdownMenuItem>
                {p.status !== "review" && <DropdownMenuItem onSelect={() => setStatus.mutate("review")}>Mark as in review</DropdownMenuItem>}
                {p.status !== "active" && <DropdownMenuItem onSelect={() => setStatus.mutate("active")}>Mark as active</DropdownMenuItem>}
                {p.status !== "archived" && (
                  <DropdownMenuItem onSelect={() => setStatus.mutate("archived")}>
                    <Archive /> Archive project
                  </DropdownMenuItem>
                )}
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    danger
                    onSelect={async () => {
                      const r = await confirm({ title: "Delete this project permanently?", description: "All its media, clips, exports and files will be removed, and the copies this browser kept are removed too. This can't be undone. Consider archiving instead.", confirmLabel: "Delete project", tone: "danger" });
                      if (r.confirmed) remove.mutate();
                    }}
                  >
                    <Trash2 /> Delete permanently
                  </DropdownMenuItem>
                </>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Tabs defaultValue="media" className="min-w-0">
          <TabsList>
            <TabsTrigger value="media">
              <Library className="size-4" /> Media <Badge>{assets.data?.length ?? 0}</Badge>
            </TabsTrigger>
            <TabsTrigger value="clips">
              <Clapperboard className="size-4" /> Clips <Badge>{clips.data?.filter((c) => c.status !== "suggested").length ?? 0}</Badge>
            </TabsTrigger>
            <TabsTrigger value="exports">
              Exports <Badge>{exports_.data?.length ?? 0}</Badge>
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="size-4" /> History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="history">
            {activity.error ? (
              <ErrorState error={activity.error} onRetry={activity.refetch} />
            ) : activity.isLoading ? (
              <SkeletonRows rows={4} />
            ) : !activity.data?.length ? (
              <EmptyState icon={History} title="No activity yet" description="Uploads, processing runs, edits and exports are recorded here permanently." />
            ) : (
              <Panel>
                <ol className="p-5">
                  {activity.data.map((a, i) => (
                    <li key={a.at + a.kind + i} className="relative flex gap-3 pb-5 last:pb-0">
                      {i < activity.data!.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-border" aria-hidden />}
                      <span className={cn("relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-background", { neutral: "bg-accent", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[a.tone])} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="text-[13.5px] font-medium">
                            {internalPath(a.href) ? (
                              <Link href={internalPath(a.href)!} className="hover:text-accent-strong hover:underline">
                                {a.title}
                              </Link>
                            ) : (
                              a.title
                            )}
                          </span>
                          <span className="text-xs text-subtle">{formatDateTime(a.at)}</span>
                        </div>
                        <div className="truncate text-xs text-muted">
                          {a.actor ?? "System"}
                          {a.detail ? ` · ${a.detail}` : ""}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </Panel>
            )}
          </TabsContent>

          <TabsContent value="media">
            {assets.error ? (
              <ErrorState error={assets.error} onRetry={assets.refetch} />
            ) : assets.isLoading ? (
              <SkeletonRows rows={3} />
            ) : !assets.data?.length ? (
              <EmptyState icon={Upload} title="No videos in this project" description="Upload a source video, then process it to get a transcript and suggested clips." action={<Button variant="primary" onClick={() => setUpload(true)}><Upload /> Upload video</Button>} />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {assets.data.map((a) => (
                  <AssetCard key={a.id} asset={a} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="clips">
            {!clips.data?.length ? (
              <EmptyState icon={Clapperboard} title="No clips yet" description="Process a source video to get suggested moments, or create a clip manually from its page." />
            ) : (
              <Panel>
                <ul className="divide-y divide-border">
                  {clips.data.map((c) => (
                    <li key={c.id}>
                      <Link href={`/editor/${c.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/50">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13.5px] font-medium">{c.title}</div>
                          <div className="truncate text-xs text-muted">
                            {c.asset_title} · {formatDuration(c.start_s)}–{formatDuration(c.end_s)} ({Math.round(c.end_s - c.start_s)}s) · {c.aspect_ratio}
                          </div>
                        </div>
                        {c.status === "suggested" && <Badge tone="accent">Suggested</Badge>}
                        {c.status === "exported" && <Badge tone="success">Exported</Badge>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </TabsContent>

          <TabsContent value="exports">
            {!exports_.data?.length ? (
              <EmptyState icon={Clapperboard} title="No exports yet" description="Open a clip in the editor to render a vertical export." />
            ) : (
              <Panel>
                <ul className="divide-y divide-border">
                  {exports_.data.map((e) => (
                    <li key={e.id} className="flex items-center gap-4 px-5 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium">{e.clip_title}</div>
                        <div className="truncate text-xs text-muted">
                          {e.preset.replace(/_/g, " ")} · {relativeTime(e.created_at)}
                        </div>
                      </div>
                      <StatusBadge map={EXPORT_STATUS} value={e.status} />
                      {e.status === "ready" && (
                        <Button asChild variant="secondary" size="sm">
                          <a href={`/api/exports/${e.id}/download`} download>
                            <Download /> MP4
                          </a>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </TabsContent>
        </Tabs>

        <aside>
          <Panel className="p-5">
            <h2 className="mb-1 text-sm font-semibold">Details</h2>
            <dl className="divide-y divide-border">
              <KeyValue label="Client">{p.client_name || "—"}</KeyValue>
              <KeyValue label="Due">{p.due_date ? formatDate(p.due_date) : "—"}</KeyValue>
              <KeyValue label="Created">{formatDate(p.created_at)}</KeyValue>
              <KeyValue label="Updated">{relativeTime(p.updated_at)}</KeyValue>
            </dl>
          </Panel>
        </aside>
      </div>

      <ProjectDialog open={editing} onOpenChange={setEditing} project={p} />
      <UploadDialog open={upload} onOpenChange={setUpload} projectId={p.id} />
    </>
  );
}
