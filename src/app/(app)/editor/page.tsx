"use client";

import { Clapperboard, Lock, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/controls";
import { useSession, useWsQuery } from "@/lib/session";
import type { Clip } from "@/lib/types";
import { formatDuration, relativeTime } from "@/lib/utils";

export default function EditorIndexPage() {
  const { can } = useSession();
  const [tab, setTab] = useState("draft,exported");
  const clips = useWsQuery<Clip[]>(["clips", "all", tab], `/clips?status=${tab}`);

  return (
    <>
      <PageHeader title="Clip Editor" description="Trim, reframe to 9:16 and caption clips, then render them through the rights gate. Pick a clip to open it." />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="draft,exported" aria-controls={undefined}>Your clips</TabsTrigger>
          <TabsTrigger value="suggested" aria-controls={undefined}>
            <Sparkles className="size-4" /> Suggested moments
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {clips.error ? (
        <ErrorState error={clips.error} onRetry={clips.refetch} />
      ) : clips.isLoading ? (
        <SkeletonRows />
      ) : !clips.data?.length ? (
        <EmptyState
          icon={Clapperboard}
          title={tab === "suggested" ? "No suggested moments" : "No clips yet"}
          description={tab === "suggested" ? "Process a source video and its best moments are ranked here." : "Accept a suggested moment, or create a clip from a source video's page."}
          action={
            <Button asChild variant="primary">
              <Link href="/media">Open media library</Link>
            </Button>
          }
        />
      ) : (
        <Panel>
          <PanelHeader title={tab === "suggested" ? "Ranked by score" : "Recently edited"} description={`${clips.data.length} item${clips.data.length === 1 ? "" : "s"}`} />
          <ul className="divide-y divide-border">
            {clips.data.map((c) => (
              <li key={c.id}>
                <Link href={`/editor/${c.id}`} className="flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/50">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="truncate text-[13.5px] font-medium">{c.title}</div>
                    <div className="truncate text-xs text-muted">{c.asset_title}</div>
                    {c.status === "suggested" && c.reason && <div className="mt-0.5 truncate text-xs text-subtle">{c.reason}</div>}
                  </div>
                  <span className="tabular text-xs text-muted">
                    {formatDuration(c.start_s)}–{formatDuration(c.end_s)} · {Math.round(c.end_s - c.start_s)}s
                  </span>
                  <Badge tone="neutral">{c.aspect_ratio}</Badge>
                  {c.asset_access_state && c.asset_access_state !== "active" ? (
                    <Badge tone="danger">
                      <Lock className="size-3" /> {c.asset_access_state}
                    </Badge>
                  ) : c.status === "suggested" ? (
                    <Badge tone="accent">score {Math.round((c.score ?? 0) * 100)}</Badge>
                  ) : c.status === "exported" ? (
                    <Badge tone="success">Exported</Badge>
                  ) : (
                    <Badge tone="neutral">Draft</Badge>
                  )}
                  <span className="w-24 text-right text-xs text-subtle">{relativeTime(c.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {!can("clip:write") && <p className="mt-4 text-xs text-muted">Your role is read-only: you can preview clips but not edit or export them.</p>}
    </>
  );
}
