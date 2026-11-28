"use client";

import {
  CheckCircle2,
  CircleDashed,
  Clapperboard,
  FileText,
  Loader2,
  MinusCircle,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/app/confirm";
import { JobsTable } from "@/components/app/jobs-table";
import { DecisionPanel } from "@/components/app/media-bits";
import { EmptyState, ErrorState, KeyValue, PageHeader, PageSkeleton, Panel, PanelHeader, useCrumb } from "@/components/app/page-bits";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tooltip } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { ASSET_STATUS, LICENCE_STATUS, STEP_LABELS, STEP_ORDER, USE_CODES, sourceLabel } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Asset, Clip, Country, Decision, Engines, Job, Licence, PipelineStep, Scene, Transcript } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDateTime, formatDuration } from "@/lib/utils";

export default function MediaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { wid, can } = useSession();
  const confirm = useConfirm();
  const video = useRef<HTMLVideoElement>(null);
  const stopAt = useRef<number | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [editing, setEditing] = useState(false);
  const [inOut, setInOut] = useState<{ start: number | null; end: number | null }>({ start: null, end: null });
  const [clipTitle, setClipTitle] = useState("");

  const busyJob = (jobs?: Job[]) => jobs?.some((j) => j.kind === "process_source" && (j.status === "queued" || j.status === "running"));
  const jobs = useWsQuery<Job[]>(["jobs", "asset", id], `/jobs?asset_id=${id}&limit=20`, { refetchInterval: (q) => (busyJob(q.state.data) ? 1500 : 8000) });
  const processing = busyJob(jobs.data);
  // When a job finishes the per-resource polls switch off; fetch their final state once so the page never shows stale "processing".
  const qc = useQueryClient();
  const wasProcessing = useRef(false);
  useEffect(() => {
    if (wasProcessing.current && !processing) {
      for (const key of ["media", "transcript", "scenes", "clips", "jobs"]) void qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(key) });
    }
    wasProcessing.current = !!processing;
  }, [processing, qc]);
  const asset = useWsQuery<Asset>(["media", id], `/media/${id}`, { refetchInterval: processing ? 2000 : false });
  const suspended = asset.data?.access_state !== "active";
  const ready = asset.data && !suspended;
  const transcript = useWsQuery<Transcript>(["transcript", id], ready ? `/media/${id}/transcript` : null, { refetchInterval: processing ? 3000 : false });
  const scenes = useWsQuery<Scene[]>(["scenes", id], ready ? `/media/${id}/scenes` : null, { refetchInterval: processing ? 3000 : false });
  const moments = useWsQuery<Clip[]>(["clips", "asset", id], `/clips?asset_id=${id}`, { refetchInterval: processing ? 3000 : false });
  const licences = useWsQuery<Licence[]>(["licences", "asset", id], `/licences?asset_id=${id}`);
  const engines = useWsQuery<Engines>(["engines"], "/engines");
  useCrumb(asset.data?.title);

  const run = useWsMutation<{ steps?: string[]; force?: boolean }, Job>((w, b) => api.post(`/workspaces/${w}/media/${id}/process`, b), { success: "Processing started", invalidate: [["jobs"], ["media"]] });
  const accept = useWsMutation<string, Clip>((w, cid) => api.post(`/workspaces/${w}/clips/${cid}/accept`), { onSuccess: (c) => router.push(`/editor/${c.id}`), invalidate: [["clips"]] });
  const dismiss = useWsMutation<string, Clip>((w, cid) => api.post(`/workspaces/${w}/clips/${cid}/reject`), { success: "Suggestion dismissed", invalidate: [["clips"]] });
  const createClip = useWsMutation<{ start: number; end: number; title: string }, Clip>(
    (w, v) => api.post(`/workspaces/${w}/clips`, { asset_id: id, title: v.title, start_s: v.start, end_s: v.end }),
    { onSuccess: (c) => router.push(`/editor/${c.id}`) },
  );
  const remove = useWsMutation<void>((w) => api.del(`/workspaces/${w}/media/${id}`), { success: "Media deleted", onSuccess: () => router.replace("/media") });
  const importSrt = useWsMutation<File, Transcript>(
    (w, f) => {
      const fd = new FormData();
      fd.set("file", f);
      return api.upload(`/workspaces/${w}/media/${id}/transcript/import`, fd);
    },
    { success: "Transcript imported", invalidate: [["transcript"], ["media"]] },
  );

  if (asset.error) return <ErrorState error={asset.error} onRetry={asset.refetch} title="Media unavailable" />;
  if (!asset.data) return <PageSkeleton />;
  const a = asset.data;
  const noRights = (licences.data?.length ?? 0) === 0 && !licences.isLoading;
  const suggested = (moments.data ?? []).filter((c) => c.status === "suggested").sort((x, y) => (y.score ?? 0) - (x.score ?? 0));
  const clips = (moments.data ?? []).filter((c) => c.status !== "suggested");
  const activeJob = jobs.data?.find((j) => j.kind === "process_source" && (j.status === "running" || j.status === "queued"));
  const lastFailed = jobs.data?.find((j) => j.kind === "process_source" && j.status === "failed");
  const state = (a.pipeline_state ?? {}) as Record<string, PipelineStep>;

  const seek = (t: number, play = false, end?: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = t;
    stopAt.current = end ?? null;
    if (play) void v.play();
  };

  return (
    <>
      <PageHeader
        eyebrow={a.project_name ?? "Media"}
        title={a.title}
        description={`${a.original_filename} · ${a.width}×${a.height} · ${a.fps ? Math.round(a.fps) + " fps · " : ""}${formatDuration(a.duration_s)} · ${formatBytes(a.size_bytes)}`}
        actions={
          <>
            <StatusBadge map={ASSET_STATUS} value={a.status} />
            {can("media:process") && !suspended && (
              <>
                {noRights ? (
                  <Tooltip content="Processing is locked until a rights record exists for this asset">
                    <span>
                      <Button variant="primary" disabled>
                        <Sparkles /> Process
                      </Button>
                    </span>
                  </Tooltip>
                ) : (
                  <Button variant="primary" loading={run.isPending || !!processing} onClick={() => run.mutate({})}>
                    <Sparkles /> {a.status === "ready" ? "Resume / re-check" : lastFailed ? "Retry processing" : "Process source"}
                  </Button>
                )}
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="Media actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {can("media:write") && (
                  <DropdownMenuItem onSelect={() => setEditing(true)}>
                    <Pencil /> Edit metadata
                  </DropdownMenuItem>
                )}
                {can("media:process") && !suspended && !noRights && (
                  <>
                    <DropdownMenuItem disabled={!!processing} onSelect={() => run.mutate({ steps: ["suggest"], force: true })}>
                      <RefreshCw /> Regenerate suggestions
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={!!processing} onSelect={() => run.mutate({ steps: ["transcribe", "suggest"], force: true })}>
                      <RefreshCw /> Re-run transcription
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={!!processing} onSelect={() => run.mutate({ force: true })}>
                      <RefreshCw /> Re-run everything
                    </DropdownMenuItem>
                  </>
                )}
                {can("settings:manage") && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      danger
                      onSelect={async () => {
                        const r = await confirm({ title: "Delete this media permanently?", description: "The original, proxy, thumbnails, clips and exports will be deleted. The deletion is recorded in the audit log.", confirmLabel: "Delete media", tone: "danger" });
                        if (r.confirmed) remove.mutate();
                      }}
                    >
                      <Trash2 /> Delete media
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {suspended && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/[0.07] p-4">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-danger" />
          <div className="text-[13.5px]">
            <div className="font-medium">This asset is {a.access_state}. Playback, processing and exports are disabled.</div>
            <div className="mt-0.5 text-muted">{a.access_state_reason ?? "All of its licences were revoked."} A rights manager can attach a new licence to restore access.</div>
          </div>
        </div>
      )}
      {noRights && !suspended && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-warning/30 bg-warning/[0.07] p-4 text-[13.5px]">
          <ShieldCheck className="size-5 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <div className="font-medium">No rights record yet</div>
            <div className="text-muted">Register ownership or a licence before this asset can be processed or clipped.</div>
          </div>
          {can("rights:write") && (
            <Button asChild variant="secondary">
              <Link href={`/rights?new=1&asset=${a.id}`}>Register rights</Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* player */}
          <div className="overflow-hidden rounded-xl border border-border bg-black">
            {suspended ? (
              <div className="checker grid aspect-video place-items-center text-sm text-muted">Playback disabled</div>
            ) : (
              <video
                ref={video}
                src={`/api/workspaces/${wid}/media/${id}/stream`}
                controls
                preload="metadata"
                className="aspect-video w-full bg-black"
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setPlayhead(t);
                  if (stopAt.current != null && t >= stopAt.current) {
                    e.currentTarget.pause();
                    stopAt.current = null;
                  }
                }}
              />
            )}
          </div>

          <Tabs defaultValue="moments">
            <TabsList>
              <TabsTrigger value="moments">
                <Sparkles className="size-4" /> Suggested moments <Badge>{suggested.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="transcript">
                <FileText className="size-4" /> Transcript <Badge>{transcript.data?.segments.length ?? 0}</Badge>
              </TabsTrigger>
              <TabsTrigger value="scenes">
                Scenes <Badge>{scenes.data?.length ?? 0}</Badge>
              </TabsTrigger>
              <TabsTrigger value="rights">Rights &amp; provenance</TabsTrigger>
              <TabsTrigger value="jobs">Jobs</TabsTrigger>
            </TabsList>

            {/* Moments ----------------------------------------------------- */}
            <TabsContent value="moments" className="space-y-5">
              {can("clip:write") && !suspended && (
                <Panel className="p-4">
                  <div className="mb-3 text-[13px] font-medium">Create a clip from the player</div>
                  <div className="flex flex-wrap items-end gap-3">
                    <Button variant="secondary" size="sm" onClick={() => setInOut((s) => ({ ...s, start: playhead }))}>
                      Set in · <span className="tabular">{inOut.start != null ? formatDuration(inOut.start, true) : "—"}</span>
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setInOut((s) => ({ ...s, end: playhead }))}>
                      Set out · <span className="tabular">{inOut.end != null ? formatDuration(inOut.end, true) : "—"}</span>
                    </Button>
                    <div className="min-w-48 flex-1">
                      <label htmlFor="clip-title" className="sr-only">
                        Clip title
                      </label>
                      <Input id="clip-title" placeholder="Clip title" value={clipTitle} onChange={(e) => setClipTitle(e.target.value)} />
                    </div>
                    <Button
                      variant="primary"
                      loading={createClip.isPending}
                      disabled={inOut.start == null || inOut.end == null || inOut.end <= inOut.start || !clipTitle.trim() || noRights}
                      onClick={() => createClip.mutate({ start: inOut.start!, end: inOut.end!, title: clipTitle.trim() })}
                    >
                      <Clapperboard /> Create &amp; edit
                    </Button>
                  </div>
                </Panel>
              )}
              {moments.isLoading ? null : suggested.length === 0 ? (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title={processing ? "Finding the best moments…" : "No suggestions yet"}
                  description={processing ? "Suggestions appear here as soon as the ranking step finishes." : a.status === "ready" ? "Everything has been reviewed or dismissed. Regenerate suggestions from the ••• menu." : "Process the source to rank clip-worthy moments using the transcript, scenes and audio."}
                />
              ) : (
                <ul className="space-y-3">
                  {suggested.map((c, i) => (
                    <li key={c.id} className="rounded-xl border border-border bg-surface p-4 shadow-lift">
                      <div className="flex flex-wrap items-start gap-4">
                        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent/12 text-sm font-semibold text-accent-strong tabular">{i + 1}</div>
                        <div className="min-w-0 flex-1 basis-60">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-[14px] font-medium">{c.title}</h3>
                            {c.rank_method && (
                              <Tooltip content={c.rank_method.startsWith("semantic") ? `Ranked by a local sentence-embedding model (${c.rank_method.slice(9)}): topic coherence, hook strength, takeaway value, boundaries and delivery.` : "Ranked by transparent rules (no transcript or model unavailable)."}>
                                <Badge tone={c.rank_method.startsWith("semantic") ? "accent" : "neutral"}>{c.rank_method.startsWith("semantic") ? "AI semantic" : "Rule-based"}</Badge>
                              </Tooltip>
                            )}
                          </div>
                          <p className="mt-0.5 text-[13px] text-muted">{c.reason}</p>
                          <div className="tabular mt-2 flex items-center gap-3 text-xs text-subtle">
                            <span>
                              {formatDuration(c.start_s)} – {formatDuration(c.end_s)} · {Math.round(c.end_s - c.start_s)}s
                            </span>
                            <span className="flex items-center gap-1.5">
                              <span className="h-1 w-16 overflow-hidden rounded-full bg-surface-3">
                                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round((c.score ?? 0) * 100)}%` }} />
                              </span>
                              score {Math.round((c.score ?? 0) * 100)}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => seek(c.start_s, true, c.end_s)}>
                            <Play /> Preview
                          </Button>
                          {can("clip:write") && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => dismiss.mutate(c.id)}>
                                Dismiss
                              </Button>
                              <Button variant="primary" size="sm" loading={accept.isPending && accept.variables === c.id} onClick={() => accept.mutate(c.id)}>
                                Edit clip
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {clips.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[13px] font-medium text-muted">Your clips from this source</h3>
                  <Panel>
                    <ul className="divide-y divide-border">
                      {clips.map((c) => (
                        <li key={c.id}>
                          <Link href={`/editor/${c.id}`} className="flex items-center gap-3 px-4 py-3 text-[13px] transition-colors hover:bg-surface-2/50">
                            <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                            <span className="tabular text-xs text-muted">
                              {formatDuration(c.start_s)}–{formatDuration(c.end_s)}
                            </span>
                            <Badge tone={c.status === "exported" ? "success" : "neutral"}>{c.status}</Badge>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                </div>
              )}
            </TabsContent>

            {/* Transcript ----------------------------------------------------- */}
            <TabsContent value="transcript">
              <TranscriptView
                assetId={id}
                transcript={transcript.data}
                loading={transcript.isLoading}
                playhead={playhead}
                canEdit={can("clip:write") && !suspended}
                canImport={can("media:process") && !suspended}
                onSeek={(t) => seek(t, true)}
                onImport={(f) => importSrt.mutate(f)}
                importing={importSrt.isPending}
                engines={engines.data}
                step={state.transcribe}
              />
            </TabsContent>

            {/* Scenes ---------------------------------------------------------- */}
            <TabsContent value="scenes">
              {!scenes.data?.length ? (
                <EmptyState compact icon={CircleDashed} title="No scenes detected yet" description="Scene detection runs as part of processing." />
              ) : (
                <>
                  <p className="mb-3 text-[13px] text-muted">
                    {scenes.data.length} scene{scenes.data.length === 1 ? "" : "s"} detected with {scenes.data[0]?.detector === "pyscenedetect" ? "PySceneDetect (content detector)" : "FFmpeg scene filter"}. Click a scene to jump to it.
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {scenes.data.map((s) => (
                      <button key={s.id} onClick={() => seek(s.start_s, true, s.end_s)} className="group overflow-hidden rounded-lg border border-border bg-surface text-left transition-colors hover:border-border-strong">
                        <div className="aspect-video bg-surface-2">
                          {s.has_thumbnail && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={`/api/workspaces/${wid}/media/${id}/scenes/${s.id}/thumbnail`} alt={`Scene ${s.idx + 1}`} loading="lazy" className="size-full object-cover" />
                          )}
                        </div>
                        <div className="tabular flex justify-between px-2.5 py-2 text-xs">
                          <span className="font-medium">Scene {s.idx + 1}</span>
                          <span className="text-muted">
                            {formatDuration(s.start_s)} · {(s.end_s - s.start_s).toFixed(1)}s
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </TabsContent>

            {/* Rights ---------------------------------------------------------- */}
            <TabsContent value="rights" className="space-y-5">
              <RightsTab asset={a} licences={licences.data ?? []} />
            </TabsContent>

            <TabsContent value="jobs">
              <Panel>
                <JobsTable jobs={jobs.data ?? []} showAsset={false} />
              </Panel>
            </TabsContent>
          </Tabs>
        </div>

        {/* pipeline ---------------------------------------------------------- */}
        <aside className="space-y-4">
          <Panel>
            <PanelHeader title="Processing pipeline" description={activeJob ? activeJob.stage : a.status === "ready" ? "All steps complete" : "Runs locally on this machine"} />
            <ol className="p-2">
              {STEP_ORDER.map((s) => {
                const st = state[s];
                const status: string = st?.status ?? "pending";
                return (
                  <li key={s} className="flex gap-3 rounded-lg px-3 py-2.5">
                    <StepIcon status={status} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{STEP_LABELS[s]}</div>
                      <div className={cn("truncate text-xs", status === "failed" ? "text-danger" : "text-muted")} title={st?.detail}>
                        {st?.detail || (status === "pending" ? "Waiting" : "")}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {activeJob && (
              <div className="border-t border-border px-5 py-3">
                <div className="mb-1.5 flex justify-between text-xs text-muted">
                  <span>{activeJob.status === "queued" ? "Queued" : "Running"}</span>
                  <span className="tabular">{Math.round(activeJob.progress * 100)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-blue transition-[width] duration-500" style={{ width: `${activeJob.progress * 100}%` }} />
                </div>
                {activeJob.message && <p className="mt-2 text-xs text-muted" aria-live="polite">{activeJob.message}</p>}
              </div>
            )}
            {lastFailed && !processing && (
              <div className="border-t border-border p-4 text-xs">
                <div className="mb-2 font-medium text-danger">Last run failed</div>
                <div className="mb-3 line-clamp-3 font-mono text-muted">{lastFailed.error}</div>
                {can("media:process") && (
                  <Button size="sm" variant="secondary" onClick={() => run.mutate({})}>
                    <RefreshCw /> Resume from failed step
                  </Button>
                )}
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <h2 className="mb-1 text-sm font-semibold">Technical details</h2>
            <dl className="divide-y divide-border">
              <KeyValue label="Resolution">{a.width}×{a.height}</KeyValue>
              <KeyValue label="Frame rate">{a.fps ? `${a.fps} fps` : "—"}</KeyValue>
              <KeyValue label="Video codec">{a.video_codec ?? "—"}</KeyValue>
              <KeyValue label="Audio">{a.has_audio ? (a.audio_codec ?? "yes") : "none"}</KeyValue>
              <KeyValue label="Uploaded">{formatDate(a.created_at)}</KeyValue>
              <KeyValue label="By">{a.uploaded_by_name ?? "—"}</KeyValue>
            </dl>
          </Panel>
        </aside>
      </div>

      <EditMetaDialog asset={a} open={editing} onOpenChange={setEditing} />
    </>
  );
}

function StepIcon({ status }: { status: string }) {
  const c = "mt-0.5 size-4 shrink-0";
  if (status === "done") return <CheckCircle2 className={cn(c, "text-success")} />;
  if (status === "running") return <Loader2 className={cn(c, "animate-spin text-blue")} />;
  if (status === "failed") return <XCircle className={cn(c, "text-danger")} />;
  if (status === "skipped") return <MinusCircle className={cn(c, "text-warning")} />;
  return <CircleDashed className={cn(c, "text-subtle")} />;
}

/* ================================================================ Transcript */
function TranscriptView({
  assetId,
  transcript,
  loading,
  playhead,
  canEdit,
  canImport,
  onSeek,
  onImport,
  importing,
  engines,
  step,
}: {
  assetId: string;
  transcript?: Transcript;
  loading: boolean;
  playhead: number;
  canEdit: boolean;
  canImport: boolean;
  onSeek: (t: number) => void;
  onImport: (f: File) => void;
  importing: boolean;
  engines?: Engines;
  step?: PipelineStep;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const { wid } = useSession();
  const save = useWsMutation<{ id: string; text: string }, unknown>((w, v) => api.patch(`/workspaces/${w}/media/${assetId}/transcript/segments/${v.id}`, { text: v.text }), {
    success: "Line updated",
    invalidate: [["transcript"]],
    onSuccess: () => setEditingId(null),
  });
  const fileInput = (
    <label className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-2 px-4 text-sm font-medium hover:bg-surface-3", importing && "pointer-events-none opacity-50")}>
      <Upload className="size-4" /> Import SRT / VTT
      <input type="file" accept=".srt,.vtt" className="sr-only" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
    </label>
  );

  if (loading) return <div className="h-40 animate-pulse rounded-xl bg-surface-2" />;
  if (!transcript?.exists) {
    const whisper = engines?.transcription.find((e) => e.id === "faster-whisper");
    return (
      <EmptyState
        compact
        icon={FileText}
        title="No transcript yet"
        description={
          step?.status === "skipped"
            ? step.detail
            : "Transcription runs during processing. You can also import captions you already have."
        }
        action={
          <div className="flex flex-col items-center gap-3">
            {canImport && fileInput}
            {whisper && !whisper.available && <p className="max-w-sm text-xs text-subtle">Local speech-to-text isn&apos;t installed: {whisper.reason}</p>}
          </div>
        }
      />
    );
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          {transcript.segments.length} lines · {transcript.is_imported ? "imported captions" : "speech recognition"} <span className="text-subtle">({transcript.engine})</span>
        </p>
        <div className="flex gap-2">
          {canImport && fileInput}
          <Button asChild variant="secondary" size="sm">
            <a href={`/api/workspaces/${wid}/media/${assetId}/transcript.srt`} download>
              Download SRT
            </a>
          </Button>
        </div>
      </div>
      <Panel>
        <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
          {transcript.segments.map((s) => {
            const active = playhead >= s.start_s && playhead < s.end_s;
            return (
              <li key={s.id} className={cn("flex gap-3 px-4 py-2.5", active && "bg-accent/[0.07]")}>
                <button onClick={() => onSeek(s.start_s)} className="tabular w-12 shrink-0 pt-0.5 text-left text-xs text-accent-strong hover:underline" aria-label={`Jump to ${formatDuration(s.start_s)}`}>
                  {formatDuration(s.start_s)}
                </button>
                {editingId === s.id ? (
                  <form
                    className="flex min-w-0 flex-1 gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (text.trim()) save.mutate({ id: s.id, text: text.trim() });
                    }}
                  >
                    <Input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit transcript line" onKeyDown={(e) => e.key === "Escape" && setEditingId(null)} />
                    <Button type="submit" size="sm" variant="primary" loading={save.isPending}>
                      Save
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <>
                    <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed">{s.text}</p>
                    {canEdit && (
                      <Tooltip content="Edit line (also updates burned-in subtitles in future exports)">
                        <Button variant="ghost" size="icon-sm" aria-label="Edit line" onClick={() => (setEditingId(s.id), setText(s.text))}>
                          <Pencil />
                        </Button>
                      </Tooltip>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

/* ================================================================ Rights tab */
function RightsTab({ asset, licences }: { asset: Asset; licences: Licence[] }) {
  const [use, setUse] = useState("social_short_form");
  const [territory, setTerritory] = useState("WORLDWIDE");
  const { data: countryList } = useCountries();
  const check = useWsQuery<Decision>(["rights-check", asset.id, use, territory], licences.length ? `/rights/check?asset_id=${asset.id}&use=${use}&territory=${territory}` : null);
  return (
    <>
      <Panel>
        <PanelHeader title="Provenance" description="Recorded at upload and never editable after the fact" />
        <dl className="divide-y divide-border px-5">
          <KeyValue label="Source">{sourceLabel(asset.source_type)}</KeyValue>
          <KeyValue label="Ownership declaration">{asset.rights_declared_at ? `Confirmed ${formatDateTime(asset.rights_declared_at)} by ${asset.uploaded_by_name ?? "uploader"}` : "Not recorded"}</KeyValue>
          <KeyValue label="SHA-256">
            <code className="break-all font-mono text-xs text-muted">{asset.sha256}</code>
          </KeyValue>
          <KeyValue label="Notes">{asset.provenance_notes || <span className="text-subtle">None</span>}</KeyValue>
        </dl>
      </Panel>
      <Panel>
        <PanelHeader title="Licences covering this asset" actions={<Button asChild variant="ghost" size="sm"><Link href={`/rights?asset=${asset.id}`}>Manage</Link></Button>} />
        {licences.length === 0 ? (
          <EmptyState compact icon={ShieldCheck} title="No licences" description="Register ownership or a third-party licence to unlock processing." className="m-4 border-0" />
        ) : (
          <ul className="divide-y divide-border">
            {licences.map((l) => (
              <li key={l.id}>
                <Link href={`/rights/${l.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/50">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[13px] font-medium">{l.reference}</div>
                    <div className="truncate text-xs text-muted">{l.title}</div>
                  </div>
                  <span className="text-xs text-muted">{l.valid_to ? `to ${formatDate(l.valid_to)}` : "Perpetual"}</span>
                  <StatusBadge map={LICENCE_STATUS} value={l.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {licences.length > 0 && (
        <Panel className="p-5">
          <h3 className="mb-1 text-sm font-semibold">Try a use case</h3>
          <p className="mb-4 text-xs text-muted">Run the same rights check that gates exports, without rendering anything.</p>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <Field label="Intended use" htmlFor="rc-use">
              <Select value={use} onValueChange={setUse}>
                <SelectTrigger id="rc-use">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {USE_CODES.map((u) => (
                    <SelectItem key={u.value} value={u.value}>
                      {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Territory" htmlFor="rc-terr">
              <Select value={territory} onValueChange={setTerritory}>
                <SelectTrigger id="rc-terr">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WORLDWIDE">Worldwide</SelectItem>
                  {countryList?.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DecisionPanel decision={check.data} />
        </Panel>
      )}
    </>
  );
}

function useCountries() {
  return useQuery({ queryKey: ["countries"], queryFn: () => api.get<Country[]>("/reference/countries"), staleTime: Infinity });
}

/* ================================================================ Edit metadata */
function EditMetaDialog({ asset, open, onOpenChange }: { asset: Asset; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [title, setTitle] = useState(asset.title);
  const [desc, setDesc] = useState(asset.description);
  const [tags, setTags] = useState(asset.tags.join(", "));
  const [prov, setProv] = useState(asset.provenance_notes);
  const save = useWsMutation<void, Asset>(
    (w) => api.patch(`/workspaces/${w}/media/${asset.id}`, { title: title.trim(), description: desc, tags: tags.split(",").map((t) => t.trim()).filter(Boolean), provenance_notes: prov }),
    { success: "Metadata saved", onSuccess: () => onOpenChange(false) },
  );
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) { setTitle(asset.title); setDesc(asset.description); setTags(asset.tags.join(", ")); setProv(asset.provenance_notes); } onOpenChange(o); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit metadata</DialogTitle>
          <DialogDescription>The ownership declaration and file checksum can&apos;t be changed.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label="Title" htmlFor="em-title">
            <Input id="em-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} />
          </Field>
          <Field label="Description" htmlFor="em-desc" optional>
            <Textarea id="em-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} />
          </Field>
          <Field label="Tags" htmlFor="em-tags" hint="Comma separated">
            <Input id="em-tags" value={tags} onChange={(e) => setTags(e.target.value)} />
          </Field>
          <Field label="Provenance notes" htmlFor="em-prov" optional>
            <Textarea id="em-prov" value={prov} onChange={(e) => setProv(e.target.value)} rows={3} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} disabled={!title.trim()} onClick={() => save.mutate()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
