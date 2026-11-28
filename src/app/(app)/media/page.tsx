"use client";

import { Library, Search, Upload } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AssetCard } from "@/components/app/asset-card";
import { JobsTable } from "@/components/app/jobs-table";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton } from "@/components/app/page-bits";
import { UploadDialog } from "@/components/app/upload-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { SOURCE_TYPES } from "@/lib/constants";
import { useSession, useWsQuery } from "@/lib/session";
import type { Asset, Job, Project } from "@/lib/types";

const ALL = "all";

function MediaLibrary() {
  const { can } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab") === "jobs" ? "jobs" : "library";
  const [upload, setUpload] = useState(false);
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [project, setProject] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [access, setAccess] = useState(ALL);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams();
  if (debounced) qs.set("q", debounced);
  if (project !== ALL) qs.set("project_id", project);
  if (status !== ALL) qs.set("status", status);
  if (source !== ALL) qs.set("source_type", source);
  if (access !== ALL) qs.set("access_state", access);
  const filtered = qs.size > 0;

  const projects = useWsQuery<Project[]>(["projects", "all"], "/projects");
  const assets = useWsQuery<Asset[]>(["media", qs.toString()], `/media?${qs}`, {
    refetchInterval: (query) => (query.state.data?.some((a) => a.status === "processing") ? 3000 : false),
  });
  const jobs = useWsQuery<Job[]>(["jobs", "all"], "/jobs?limit=60", { refetchInterval: (query) => (query.state.data?.some((j) => j.status === "running" || j.status === "queued") ? 2500 : 10_000) });
  const activeJobs = jobs.data?.filter((j) => j.status === "queued" || j.status === "running").length ?? 0;

  return (
    <>
      <PageHeader
        title="Media Library"
        description="Source footage with its metadata, provenance and rights status. Thumbnails and playback respect rights: suspended assets are locked."
        actions={
          can("media:write") && (
            <Button variant="primary" onClick={() => setUpload(true)}>
              <Upload /> Upload media
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={(v) => router.replace(v === "jobs" ? "/media?tab=jobs" : "/media")}>
        <TabsList>
          <TabsTrigger value="library">Library{assets.data && <Badge>{assets.data.length}</Badge>}</TabsTrigger>
          <TabsTrigger value="jobs">
            Background jobs{activeJobs > 0 && <Badge tone="blue" dot pulse>{activeJobs} active</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Search media" placeholder="Search title, filename, provenance" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            </div>
            <FilterSelect label="Project" value={project} onChange={setProject} options={[[ALL, "All projects"], ...(projects.data?.map((p) => [p.id, p.name] as [string, string]) ?? [])]} />
            <FilterSelect label="Status" value={status} onChange={setStatus} options={[[ALL, "Any status"], ["uploaded", "Uploaded"], ["processing", "Processing"], ["ready", "Ready"], ["failed", "Failed"]]} />
            <FilterSelect label="Source" value={source} onChange={setSource} options={[[ALL, "Any source"], ...SOURCE_TYPES.map((s) => [s.value, s.label] as [string, string])]} />
            <FilterSelect label="Access" value={access} onChange={setAccess} options={[[ALL, "Any access"], ["active", "Active"], ["suspended", "Suspended"]]} />
          </div>
          {assets.error ? (
            <ErrorState error={assets.error} onRetry={assets.refetch} />
          ) : assets.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-64" />
              ))}
            </div>
          ) : !assets.data?.length ? (
            <EmptyState
              icon={Library}
              title={filtered ? "No media matches these filters" : "Your library is empty"}
              description={filtered ? "Try clearing a filter." : "Upload authorised source video to get started. The first step records who owns it and how you obtained it."}
              action={!filtered && can("media:write") ? <Button variant="primary" onClick={() => setUpload(true)}><Upload /> Upload media</Button> : undefined}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {assets.data.map((a) => (
                <AssetCard key={a.id} asset={a} showProject />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="jobs">
          <Panel>
            {jobs.error ? <ErrorState error={jobs.error} onRetry={jobs.refetch} /> : jobs.isLoading ? <Skeleton className="m-5 h-40" /> : <JobsTable jobs={jobs.data ?? []} />}
          </Panel>
        </TabsContent>
      </Tabs>
      <UploadDialog open={upload} onOpenChange={setUpload} />
    </>
  );
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function MediaPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <MediaLibrary />
    </Suspense>
  );
}
