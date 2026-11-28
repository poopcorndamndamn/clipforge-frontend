"use client";

import { ArrowDownAZ, FolderKanban, FolderPlus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AssetThumb } from "@/components/app/media-bits";
import { EmptyState, ErrorState, PageHeader, Panel, SkeletonRows } from "@/components/app/page-bits";
import { ProjectDialog } from "@/components/app/project-dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/controls";
import { PROJECT_STATUS } from "@/lib/constants";
import { useSession, useWsQuery } from "@/lib/session";
import type { Project } from "@/lib/types";
import { formatDate, relativeTime } from "@/lib/utils";

export default function ProjectsPage() {
  const { can } = useSession();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("updated");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams({ status, sort, order: sort === "name" ? "asc" : "desc" });
  if (debounced) params.set("q", debounced);
  const { data, error, isLoading, refetch } = useWsQuery<Project[]>(["projects", status, sort, debounced], `/projects?${params}`);
  const filtered = !!debounced || status !== "all";

  return (
    <>
      <PageHeader
        title="Projects"
        description="Each project groups source media, clips, exports and approvals for a client or campaign."
        actions={
          can("project:write") && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <FolderPlus /> New project
            </Button>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Search projects" placeholder="Search by name, client or description" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Tabs value={status} onValueChange={setStatus}>
          <TabsList className="border-0">
            {[["all", "All"], ["active", "Active"], ["review", "In review"], ["archived", "Archived"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v!} aria-controls={undefined} className="h-8 rounded-md border-0 px-3 data-[state=active]:bg-surface-3">
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto flex items-center gap-2">
          <ArrowDownAZ className="size-4 text-subtle" aria-hidden />
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-40" aria-label="Sort projects">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="updated">Recently updated</SelectItem>
              <SelectItem value="created">Newest</SelectItem>
              <SelectItem value="name">Name A–Z</SelectItem>
              <SelectItem value="due">Due date</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <SkeletonRows rows={5} />
      ) : !data?.length ? (
        <EmptyState
          icon={FolderKanban}
          title={filtered ? "No projects match" : "No projects yet"}
          description={filtered ? "Try a different search or filter." : "Create your first project, then upload authorised source video to it."}
          action={!filtered && can("project:write") ? <Button variant="primary" onClick={() => setCreating(true)}><FolderPlus /> New project</Button> : filtered ? <Button variant="secondary" onClick={() => (setQ(""), setStatus("all"))}>Clear filters</Button> : undefined}
        />
      ) : (
        <Panel className="overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,2.4fr)_1fr_0.7fr_0.7fr_0.9fr_1fr] gap-4 border-b border-border px-5 py-2.5 text-xs font-medium text-subtle md:grid">
            <span>Project</span>
            <span>Client</span>
            <span>Assets</span>
            <span>Clips</span>
            <span>Status</span>
            <span className="text-right">Updated</span>
          </div>
          <ul className="divide-y divide-border">
            {data.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} onMouseEnter={() => router.prefetch(`/projects/${p.id}`)} className="grid items-center gap-x-4 gap-y-1 px-5 py-3.5 transition-colors hover:bg-surface-2/50 md:grid-cols-[minmax(0,2.4fr)_1fr_0.7fr_0.7fr_0.9fr_1fr]">
                  <span className="flex min-w-0 items-center gap-3.5">
                    {p.thumbnail_asset_id ? (
                      <AssetThumb assetId={p.thumbnail_asset_id} hasThumbnail className="hidden w-20 shrink-0 sm:block" />
                    ) : (
                      <span className="hidden aspect-video w-20 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 sm:grid">
                        <FolderKanban className="size-4 text-subtle" />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium">{p.name}</span>
                      <span className="block truncate text-xs text-muted">{p.description || "No description"}</span>
                    </span>
                  </span>
                  <span className="truncate text-[13px] text-muted">{p.client_name || "—"}</span>
                  <span className="tabular text-[13px]">{p.asset_count}</span>
                  <span className="tabular text-[13px]">
                    {p.clip_count}
                    {p.pending_approvals > 0 && (
                      <Badge tone="warning" className="ml-2">
                        {p.pending_approvals} pending
                      </Badge>
                    )}
                  </span>
                  <span>
                    <StatusBadge map={PROJECT_STATUS} value={p.status} />
                  </span>
                  <span className="text-[13px] text-muted md:text-right">
                    {relativeTime(p.updated_at)}
                    {p.due_date && <span className="block text-[11px] text-subtle">Due {formatDate(p.due_date, { month: "short", day: "numeric" })}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <ProjectDialog open={creating} onOpenChange={setCreating} onSaved={(p) => router.push(`/projects/${p.id}`)} />
    </>
  );
}
