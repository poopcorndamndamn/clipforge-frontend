"use client";

import { Ban, CircleAlert, Clock3, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { StatusBadge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { JOB_STATUS } from "@/lib/constants";
import { useSession, useWsMutation } from "@/lib/session";
import type { Job } from "@/lib/types";
import { formatDateTime, relativeTime } from "@/lib/utils";
import { EmptyState } from "./page-bits";

const KIND: Record<string, string> = { process_source: "Process source", render_export: "Render export" };

export function JobsTable({ jobs, showAsset = true }: { jobs: Job[]; showAsset?: boolean }) {
  const { can } = useSession();
  const retry = useWsMutation<string, Job>((wid, id) => api.post(`/workspaces/${wid}/jobs/${id}/retry`), { success: "Job re-queued — it will resume from the failed step" });
  const cancel = useWsMutation<string, Job>((wid, id) => api.post(`/workspaces/${wid}/jobs/${id}/cancel`), { success: "Job cancelled" });

  if (!jobs.length) return <EmptyState compact icon={Clock3} title="No jobs yet" description="Processing and render jobs show up here with live progress." />;
  return (
    <ul className="divide-y divide-border">
      {jobs.map((j) => (
        <li key={j.id} className="px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <StatusBadge map={JOB_STATUS} value={j.status} />
            <div className="min-w-0 flex-1 basis-48">
              <div className="truncate text-[13.5px] font-medium">
                {KIND[j.kind] ?? j.kind}
                {showAsset && j.asset_title && (
                  <>
                    {" · "}
                    {j.asset_id ? (
                      <Link href={`/media/${j.asset_id}`} className="text-muted hover:text-foreground hover:underline">
                        {j.asset_title}
                      </Link>
                    ) : (
                      j.asset_title
                    )}
                  </>
                )}
              </div>
              <div className="truncate text-xs text-muted">
                {j.status === "running" || j.status === "queued" ? j.stage : j.status === "succeeded" ? `Finished ${relativeTime(j.finished_at)}` : j.message || j.stage}
                {j.attempts > 1 && ` · attempt ${j.attempts}`}
                <span className="text-subtle"> · started {formatDateTime(j.started_at ?? j.created_at)}</span>
              </div>
            </div>
            {(j.status === "running" || j.status === "queued") && (
              <div className="flex w-44 items-center gap-2">
                <Progress value={j.progress} tone="blue" />
                <span className="tabular w-9 text-right text-xs text-muted">{Math.round(j.progress * 100)}%</span>
              </div>
            )}
            {can("media:process") && (
              <div className="flex gap-1.5">
                {(j.status === "failed" || j.status === "cancelled") && (
                  <Button variant="secondary" size="sm" loading={retry.isPending && retry.variables === j.id} onClick={() => retry.mutate(j.id)}>
                    <RotateCcw /> Retry
                  </Button>
                )}
                {(j.status === "queued" || j.status === "running") && (
                  <Tooltip content="Stop this job">
                    <Button variant="ghost" size="sm" onClick={() => cancel.mutate(j.id)}>
                      <Ban /> Cancel
                    </Button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
          {j.status === "failed" && j.error && (
            <div className="mt-2.5 flex gap-2 rounded-lg border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs text-danger">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span className="min-w-0 whitespace-pre-wrap break-words font-mono">{j.error.slice(0, 500)}</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
