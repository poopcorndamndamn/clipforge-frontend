"use client";

import { Download, Film, Loader2, Play, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useConfirm } from "@/components/app/confirm";
import { EmptyState, ErrorState, PageHeader, Panel, SkeletonRows } from "@/components/app/page-bits";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { EXPORT_STATUS } from "@/lib/constants";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { Export } from "@/lib/types";
import { formatBytes, formatDuration, relativeTime } from "@/lib/utils";

export default function ExportsPage() {
  const confirm = useConfirm();
  const [preview, setPreview] = useState<Export | null>(null);
  const { data, error, isLoading, refetch } = useApiQuery<Export[]>(["exports", "all"], "/exports?limit=200", {
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "queued" || e.status === "rendering") ? 1500 : 15_000),
  });
  const retry = useApiMutation<string, Export>((id) => api.post(`/exports/${id}/retry`), { success: "Render re-queued", invalidate: [["exports"], ["jobs"]] });
  const remove = useApiMutation<string>((id) => api.del(`/exports/${id}`), { success: "Export deleted", invalidate: [["exports"], ["dashboard"]] });
  const rendering = data?.some((e) => e.status === "queued" || e.status === "rendering");

  return (
    <>
      <PageHeader title="Exports" description="Every clip you have rendered. Clips rendered on your device were saved to your downloads; server renders can be downloaded here." actions={rendering ? <Loader2 className="size-4 animate-spin text-blue" aria-label="Rendering" /> : undefined} />
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <SkeletonRows rows={4} />
      ) : !data?.length ? (
        <EmptyState
          icon={Film}
          title="No exports yet"
          description="Open a clip in the editor and choose Render export. Finished MP4s show up here."
          action={
            <Button asChild variant="primary">
              <Link href="/editor">Open the clip editor</Link>
            </Button>
          }
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-border">
            {data.map((e) => (
              <li key={e.id} className="space-y-2 px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="truncate text-[14px] font-medium">
                      <Link href={`/editor/${e.clip_id}`} className="hover:text-accent-strong hover:underline">
                        {e.clip_title ?? "Clip"}
                      </Link>
                    </div>
                    <div className="truncate text-xs text-muted">
                      {e.project_name ? `${e.project_name} · ` : ""}
                      {e.width}×{e.height}
                      {e.duration_s ? ` · ${formatDuration(e.duration_s)}` : ""}
                      {e.size_bytes > 0 ? ` · ${formatBytes(e.size_bytes)}` : ""} · {relativeTime(e.created_at)}
                    </div>
                  </div>
                  <StatusBadge map={EXPORT_STATUS} value={e.status} />
                  <div className="flex gap-1.5">
                    {e.status === "ready" && e.local && <span className="py-1.5 text-xs text-muted">Saved on your device when it rendered</span>}
                    {e.status === "ready" && !e.local && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => setPreview(e)}>
                          <Play /> Preview
                        </Button>
                        <Button asChild variant="primary" size="sm">
                          <a href={`/api/exports/${e.id}/download`} download>
                            <Download /> Download MP4
                          </a>
                        </Button>
                      </>
                    )}
                    {e.status === "failed" && e.local && (
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/editor/${e.clip_id}`}>
                          <RotateCcw /> Render again
                        </Link>
                      </Button>
                    )}
                    {e.status === "failed" && !e.local && (
                      <Button variant="secondary" size="sm" loading={retry.isPending && retry.variables === e.id} onClick={() => retry.mutate(e.id)}>
                        <RotateCcw /> Retry
                      </Button>
                    )}
                    {(e.status === "ready" || e.status === "failed" || (e.local && e.status === "rendering")) && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete export of ${e.clip_title ?? "clip"}`}
                        onClick={async () => {
                          const r = await confirm({ title: "Delete this export?", description: "The rendered MP4 is removed. The clip itself is kept, so you can render it again.", confirmLabel: "Delete export", tone: "danger" });
                          if (r.confirmed) remove.mutate(e.id);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </div>
                {e.local && e.status === "rendering" && <p className="text-xs text-muted">Rendering on a device. If the tab was closed it will not finish: delete this entry and render again.</p>}
                {!e.local && (e.status === "queued" || e.status === "rendering") && (
                  <div className="flex items-center gap-2">
                    <Progress value={e.progress} tone="blue" />
                    <span className="tabular w-10 text-right text-xs text-muted">{Math.round(e.progress * 100)}%</span>
                  </div>
                )}
                {e.error && <p className="text-xs text-danger">{e.error}</p>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{preview?.clip_title ?? "Preview"}</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center p-5">{preview && <video src={`/api/exports/${preview.id}/stream`} controls autoPlay className="max-h-[65vh] rounded-lg bg-black" />}</div>
        </DialogContent>
      </Dialog>
    </>
  );
}
