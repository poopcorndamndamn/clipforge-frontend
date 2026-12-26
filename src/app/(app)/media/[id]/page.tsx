"use client";

import {
  CheckCircle2,
  CircleDashed,
  Clapperboard,
  Cpu,
  Download,
  Search,
  FileText,
  Loader2,
  MinusCircle,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/confirm";
import { ClipWishes, emptyWishes, hasWishes, wishesToRequest, type Wishes } from "@/components/app/clip-wishes";
import { HelperOfferDialog } from "@/components/app/helper-offer-dialog";
import { OwnVideoSteps } from "@/components/app/own-video-steps";
import { JobsTable } from "@/components/app/jobs-table";
import { UploadDialog } from "@/components/app/upload-dialog";
import { ViralBadge } from "@/components/app/viral-meter";
import { EmptyState, ErrorState, KeyValue, PageSkeleton, Panel, PanelHeader, useCrumb } from "@/components/app/page-bits";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "@/components/ui/menus";
import { api, errorMessage } from "@/lib/api";
import { canInstallHelper, helperAvailable } from "@/lib/local/helper";
import { probeSource } from "@/lib/local/probe";
import { forgetSource } from "@/lib/local/source";
import { useVideoSource } from "@/lib/local/use-video-source";
import { AnalysisBanner } from "@/components/app/analysis-banner";
import { useLocalWork } from "@/lib/local/work";
import { scoreVisual, topicToSee } from "@/lib/local/visual";
import { ASSET_STATUS, STEP_LABELS, STEP_ORDER } from "@/lib/constants";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { Asset, Clip, Engines, Export, Job, PipelineStep, Preset, Scene, Transcript } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDuration } from "@/lib/utils";

/** Every stage of a pasted-link import: the server downloads it, a helper computer downloads it (YouTube), or the server stores what the helper uploaded. */
const IMPORT_KINDS: string[] = ["import_link", "import_helper", "import_finish"];

export default function MediaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const confirm = useConfirm();
  const video = useRef<HTMLVideoElement>(null);
  const work = useLocalWork();
  const stopAt = useRef<number | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [editing, setEditing] = useState(false);
  const [inOut, setInOut] = useState<{ start: number | null; end: number | null }>({ start: null, end: null });
  const [clipTitle, setClipTitle] = useState("");
  const [addFromDevice, setAddFromDevice] = useState(false);
  const [helperOffer, setHelperOffer] = useState(false);

  const busyJob = (jobs?: Job[]) => jobs?.some((j) => (j.kind === "process_source" || IMPORT_KINDS.includes(j.kind)) && (j.status === "queued" || j.status === "running"));
  const jobs = useApiQuery<Job[]>(["jobs", "asset", id], `/jobs?asset_id=${id}&limit=20`, { refetchInterval: (q) => (busyJob(q.state.data) ? 1500 : 8000) });
  const processing = busyJob(jobs.data) || work.isAnalyzing(id);
  // When a job finishes the per-resource polls switch off; fetch their final state once so the page never shows stale "processing".
  const qc = useQueryClient();
  const wasProcessing = useRef(false);
  useEffect(() => {
    if (wasProcessing.current && !processing) {
      for (const key of ["media", "transcript", "scenes", "clips", "jobs"]) void qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(key) });
    }
    wasProcessing.current = !!processing;
  }, [processing, qc]);
  const asset = useApiQuery<Asset>(["media", id], `/media/${id}`, { refetchInterval: processing ? 2000 : false });
  const ready = !!asset.data;
  const source = useVideoSource(asset.data);
  const localTask = work.tasks.find((t) => t.id === `analyze:${id}`);
  const transcript = useApiQuery<Transcript>(["transcript", id], ready ? `/media/${id}/transcript` : null, { refetchInterval: processing ? 3000 : false });
  const scenes = useApiQuery<Scene[]>(["scenes", id], ready ? `/media/${id}/scenes` : null, { refetchInterval: processing ? 3000 : false });
  const moments = useApiQuery<Clip[]>(["clips", "asset", id], `/clips?asset_id=${id}`, { refetchInterval: processing ? 3000 : false });
  const engines = useApiQuery<Engines>(["engines"], "/engines");
  // The ZIP holds only clips that are already rendered, so the link appears once one of this video's clips has a finished export.
  // The exports list has no per-video filter, so it is asked for this video's project (newest first) and narrowed here. Renders made in the
  // browser are "ready" but have no stored file, so they do not count. It is re-read every 3 s while a render of this video is running.
  const projectExports = useApiQuery<Export[]>(["exports", "project", asset.data?.project_id], asset.data && !asset.data.source_local ? `/exports?project_id=${asset.data.project_id}&limit=300` : null, {
    refetchInterval: (q) => (q.state.data?.some((x) => x.asset_id === id && (x.status === "queued" || x.status === "rendering")) ? 3000 : false),
  });
  const hasRendered = (projectExports.data ?? []).some((x) => x.asset_id === id && x.status === "ready" && !x.local);
  useCrumb(asset.data?.title);

  const run = useApiMutation<{ steps?: string[]; force?: boolean }, Job>((b) => api.post(`/media/${id}/process`, b), { success: "Processing started", invalidate: [["jobs"], ["media"]] });
  const accept = useApiMutation<string, Clip>((cid) => api.post(`/clips/${cid}/accept`), { onSuccess: (c) => router.push(`/editor/${c.id}`), invalidate: [["clips"]] });
  const dismiss = useApiMutation<string, Clip>((cid) => api.post(`/clips/${cid}/reject`), { success: "Suggestion dismissed", invalidate: [["clips"]] });
  const createClip = useApiMutation<{ start: number; end: number; title: string }, Clip>(
    (v) => api.post("/clips", { asset_id: id, title: v.title, start_s: v.start, end_s: v.end }),
    { onSuccess: (c) => router.push(`/editor/${c.id}`) },
  );
  const [query, setQuery] = useState("");
  const [wishes, setWishes] = useState<Wishes>(emptyWishes);
  const [understood, setUnderstood] = useState<string[]>([]);
  const lastLooked = useRef<string | null>(null);
  const instruct = useApiMutation<{ regenerate?: boolean; apply_to_existing?: boolean }, { understood: string[]; clips: Clip[] }>(
    async (flags) => {
      // A video that stays on this device cannot be looked at by the server: when the wishes ask for something to SEE, the
      // browser scores the frames first (numbers only are sent), then the server picks the moments.
      if (flags.regenerate && asset.data?.source_local) {
        const saved = await api.post<{ preferences: Record<string, unknown> }>(`/media/${id}/instructions`, wishesToRequest(wishes, { ...flags, regenerate: false }));
        const topic = topicToSee(saved.preferences);
        if (topic && lastLooked.current !== topic) {
          if (!source.src) toast.warning("Select the video file again (button at the top) so I can look at the pictures. Using what is said for now.");
          else {
            const t = toast.loading(`Looking for “${topic}” on screen…`);
            try {
              const found = await scoreVisual(source.src, asset.data.duration_s ?? 0, topic, { onProgress: (f, d) => toast.loading(`${d} ${Math.round(f * 100)}%`, { id: t }) });
              await api.post(`/media/${id}/visual`, found);
              lastLooked.current = topic;
            } catch (e) {
              toast.warning(`Could not look at the pictures: ${errorMessage(e)}. Using what is said for now.`);
            } finally {
              toast.dismiss(t);
            }
          }
        }
      }
      return api.post(`/media/${id}/instructions`, wishesToRequest(wishes, flags));
    },
    {
      invalidate: [["clips"], ["media"]],
      success: (r) => (r.clips.length ? `Found ${r.clips.length} clip${r.clips.length === 1 ? "" : "s"} with your wishes` : "Saved. New clips will follow your wishes."),
      onSuccess: (r) => setUnderstood(r.understood),
    },
  );
  const presetsQ = useApiQuery<Preset[]>(["presets"], "/export-presets", { staleTime: Infinity });
  const [askLines, setAskLines] = useState<{ understood: string[]; notes: string[] } | null>(null);
  const findMoments = useApiMutation<string, { understood: string[]; notes?: string[]; clips: Clip[] }>((q) => api.post(`/media/${id}/ask`, { text: q }), {
    success: (r) => (r.clips.length ? `Made ${r.clips.length} clip${r.clips.length === 1 ? "" : "s"} from what you asked for` : "Nothing matched: see the note below"),
    invalidate: [["clips"]],
    onSuccess: (r) => {
      setAskLines({ understood: r.understood, notes: r.notes ?? [] });
      if (r.clips.length) setQuery("");
    },
  });
  const renderAllServer = useApiMutation<string, { queued: number; skipped: number; deferred?: number; message?: string }>((preset) => api.post(`/media/${id}/render-all`, { preset }), {
    success: (r) => (r.deferred && r.message ? r.message : r.queued ? `Rendering ${r.queued} clip${r.queued === 1 ? "" : "s"} on the server` : "Every clip already has a render in this resolution"),
    invalidate: [["exports"], ["jobs"]],
  });
  const retryImport = useApiMutation<void>(() => api.post(`/media/${id}/import/retry`), { success: "Download restarted", invalidate: [["media"], ["jobs"]] });
  const remove = useApiMutation<void>(() => api.del(`/media/${id}`), {
    success: "Video deleted",
    onSuccess: () => {
      // The kept copy of the video on this device goes with it.
      void forgetSource(id).catch((e: unknown) => console.warn("Could not remove the kept copy of the deleted video", e));
      router.replace("/media");
    },
  });
  const importSrt = useApiMutation<File, Transcript>(
    (f) => {
      const fd = new FormData();
      fd.set("file", f);
      return api.upload(`/media/${id}/transcript/import`, fd);
    },
    { success: "Transcript imported", invalidate: [["transcript"], ["media"]] },
  );

  /** The fixed messages for a YouTube-refused download (server or helper) always name YouTube; other failure reasons (private, copyright, unavailable, too large, network) do not. */
  const importDetail = asset.data?.status === "failed" ? (asset.data.pipeline_state as Record<string, { status?: string; detail?: string }>).import : undefined;
  const blockedByYoutube = importDetail?.status === "failed" && !!importDetail.detail?.includes("YouTube");
  useEffect(() => {
    if (!blockedByYoutube || !canInstallHelper()) return;
    try {
      if (localStorage.getItem("clipforge.local.helperOfferDismissed.v1") === "1") return;
    } catch {
      /* storage blocked: offer it anyway */
    }
    let cancelled = false;
    void helperAvailable({ fresh: true }).then((on) => {
      if (!cancelled && !on) setHelperOffer(true);
    });
    return () => {
      cancelled = true;
    };
  }, [blockedByYoutube, id]);

  if (asset.error) return <ErrorState error={asset.error} onRetry={asset.refetch} title="Media unavailable" />;
  if (!asset.data) return <PageSkeleton />;
  const a = asset.data;

  /** Device-only videos are analysed by this browser: transcribe on the GPU/CPU, then the server ranks the moments. */
  const runLocal = async () => {
    let src = source.src;
    if (!src) {
      const r = await source.chooseFile();
      if (!r.ok || !r.file) {
        if (r.message) toast.error(r.message);
        return;
      }
      src = { kind: "file", file: r.file };
    }
    try {
      work.startAnalysis(a, src, await probeSource(src));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const bestPreset = (presetsQ.data ?? []).filter((p) => p.aspect === "9:16").sort((x, y) => y.width - x.width)[0];

  /** Render every clip at the best resolution: on this device for device-only videos, otherwise on the server. */
  const renderAll = async () => {
    if (!bestPreset) return;
    const all = (moments.data ?? []).filter((c) => c.status !== "rejected");
    if (!a.source_local) return renderAllServer.mutate(bestPreset.id);
    let src = source.src;
    if (!src) {
      const r = await source.chooseFile();
      if (!r.ok || !r.file) {
        if (r.message) toast.error(r.message);
        return;
      }
      src = { kind: "file", file: r.file };
    }
    for (const c of all) work.startRender(c, bestPreset, src);
    toast.success(`Rendering ${all.length} clip${all.length === 1 ? "" : "s"} on your device. Each saves to your downloads.`);
  };

  const startProcessing = (body: { steps?: string[]; force?: boolean }) => (a.source_local ? void runLocal() : run.mutate(body));
  const suggested = (moments.data ?? []).filter((c) => c.status === "suggested").sort((x, y) => (y.viral?.score ?? y.score ?? 0) - (x.viral?.score ?? x.score ?? 0));
  const clips = (moments.data ?? []).filter((c) => c.status !== "suggested");
  const activeJob = jobs.data?.find((j) => (j.kind === "process_source" || IMPORT_KINDS.includes(j.kind)) && (j.status === "running" || j.status === "queued"));
  const waitingForHelper = activeJob?.kind === "import_helper" && activeJob.status === "queued";
  const importState = (a.pipeline_state as Record<string, { status?: string; detail?: string }>).import;
  const waitingForLink = a.status === "importing" || (a.status === "failed" && importState?.status === "failed");
  const dismissHelperOffer = (o: boolean) => {
    setHelperOffer(o);
    if (!o) {
      try {
        localStorage.setItem("clipforge.local.helperOfferDismissed.v1", "1");
      } catch {
        /* not persisted: may be offered again this visit */
      }
    }
  };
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
      <header className="mb-6 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 space-y-3">
          <p className="label flex items-center gap-2 text-subtle">
            <span className={cn("size-1.5 rounded-full", processing ? "rec-dot" : "bg-accent")} /> {a.project_name ?? "Video"}
          </p>
          <h1 className="display-md max-w-[24ch] text-[clamp(1.9rem,3.4vw,3.1rem)]">{waitingForLink && a.status === "failed" ? a.title.replace(/^Importing from (.+?)…$/, "Import from $1 failed") : a.title}</h1>
          {/* until a link has been downloaded there is no file to describe */}
          <ul className={cn("flex flex-wrap gap-1.5", waitingForLink && "hidden")} aria-label="File details">
            {[a.original_filename, a.width && a.height ? `${a.width}×${a.height}` : null, a.fps ? `${Math.round(a.fps)} fps` : null, formatDuration(a.duration_s), formatBytes(a.size_bytes)]
              .filter(Boolean)
              .map((x) => (
                <li key={x} className="timecode rounded-full border border-border bg-surface px-2.5 py-1 text-[11.5px] text-muted">
                  {x}
                </li>
              ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2">
            <StatusBadge map={ASSET_STATUS} value={a.status} />
            {/* nothing to process until the file is here: the import panel below carries the actions */}
            {!waitingForLink && (
              <Button variant="primary" loading={run.isPending || !!processing} onClick={() => startProcessing({})}>
                {a.source_local ? <Cpu /> : <Sparkles />}{" "}
                {a.source_local ? (a.status === "ready" ? "Re-analyse on this device" : "Analyse on this device") : a.status === "ready" ? "Resume / re-check" : lastFailed ? "Retry processing" : "Process video"}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="Media actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Edit details
                </DropdownMenuItem>
                {!a.source_local && (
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
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    danger
                    onSelect={async () => {
                      const r = await confirm({ title: "Delete this video permanently?", description: a.source_local ? "The clips and export records will be deleted. The video file on your computer is not touched. The copy this browser kept is removed too. This cannot be undone." : "The original, proxy, thumbnails, clips and exports will be deleted. The copy this browser kept is removed too. This cannot be undone.", confirmLabel: "Delete video", tone: "danger" });
                      if (r.confirmed) remove.mutate();
                    }}
                  >
                    <Trash2 /> Delete video
                  </DropdownMenuItem>
                </>
              </DropdownMenuContent>
            </DropdownMenu>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* player */}
          <AnalysisBanner assetId={id} onReview={() => document.getElementById("suggested-moments")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
          {waitingForLink && (
            <div className={cn("flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface-2 px-6 text-center", a.status === "importing" ? "aspect-video" : "py-8")}>
              {a.status === "importing" ? (
                <>
                  <Loader2 className="size-6 animate-spin text-accent-strong" />
                  <p className="text-[14px] font-medium">Downloading from the link…</p>
                  <p className="text-xs text-muted" aria-live="polite">{activeJob?.message || activeJob?.stage || "Starting"}{activeJob ? ` · ${Math.round(activeJob.progress * 100)}%` : ""}</p>
                  <p className="text-xs text-subtle">It is processed automatically when the download finishes. You can leave this page.</p>
                  {waitingForHelper && (
                    <p className="max-w-md text-xs text-subtle">
                      YouTube blocks cloud servers, so a helper computer fetches YouTube links. It picks this one up within a minute when it is on. If it is off, you will get a clear message, and you can add the video from your device instead.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="max-w-md text-[13.5px] text-danger">{importState?.detail ?? "The download failed."}</p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button variant="primary" onClick={() => setAddFromDevice(true)}>
                      <Upload /> Add the video file
                    </Button>
                    <Button variant="secondary" loading={retryImport.isPending} onClick={() => retryImport.mutate()}>
                      <RefreshCw /> Retry download
                    </Button>
                  </div>
                  <p className="max-w-md text-xs text-subtle">Tip: a Google Drive link (anyone with the link) imports without this problem.</p>
                  <details open={blockedByYoutube} className="w-full max-w-md rounded-lg border border-border bg-surface px-4 py-3">
                    <summary className="cursor-pointer text-left text-[13px] font-medium">Your own YouTube video? How to get the file</summary>
                    <OwnVideoSteps className="mt-3" />
                  </details>
                </>
              )}
            </div>
          )}
          <div className={cn("overflow-hidden rounded-[22px] border border-border bg-[#070707]", waitingForLink && "hidden")}>
            {source.needsFile && (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-surface-2 px-6 text-center">
                <p className="max-w-md text-[13.5px] text-muted">
                  This video lives on your computer, not on our servers. Select <span className="font-medium text-foreground">{a.original_filename}</span> again to play it and cut clips.
                </p>
                <Button
                  variant="primary"
                  onClick={async () => {
                    const r = await source.chooseFile();
                    if (r.message) toast.error(r.message);
                  }}
                >
                  Select the video file
                </Button>
              </div>
            )}
            <video
              ref={video}
              src={source.previewUrl ?? undefined}
              hidden={source.needsFile}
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
            {!source.needsFile && (a.duration_s ?? 0) > 0 && (
              <MomentStrip
                duration={a.duration_s ?? 1}
                playhead={playhead}
                suggested={suggested}
                clips={clips}
                onSeek={(t) => seek(t)}
                onPlay={(c) => seek(c.start_s, true, c.end_s)}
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
              <TabsTrigger value="jobs">Jobs</TabsTrigger>
            </TabsList>

            {/* Moments ----------------------------------------------------- */}
            <TabsContent value="moments" className="space-y-5">
              <details open className="group rounded-2xl border border-border bg-surface [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none select-none items-center gap-2 px-4 py-3.5 text-[13.5px] font-medium">
                  <Sparkles className="size-4 shrink-0 text-accent" />
                  Describe the clips you want <span className="font-normal text-subtle">(a sentence is enough: “5 clips full of cars, neon captions”)</span>
                </summary>
                <div className="space-y-4 border-t border-border p-4">
                  <ClipWishes value={wishes} onChange={setWishes} disabled={instruct.isPending} idPrefix="vid" />
                  {understood.length > 0 && (
                    <div className="rounded-lg border border-border bg-surface-2/60 p-3">
                      <div className="mb-1.5 text-xs font-medium">Here is what I understood</div>
                      <div className="flex flex-wrap gap-1.5">
                        {understood.map((u) => (
                          <Badge key={u} tone="accent">
                            {u}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" size="sm" loading={instruct.isPending && instruct.variables?.regenerate === true} disabled={!hasWishes(wishes) || a.status !== "ready"} onClick={() => instruct.mutate({ regenerate: true })}>
                      Find new clips with this
                    </Button>
                    <Button variant="secondary" size="sm" loading={instruct.isPending && instruct.variables?.apply_to_existing === true} disabled={!hasWishes(wishes)} onClick={() => instruct.mutate({ apply_to_existing: true })}>
                      Restyle my existing clips
                    </Button>
                  </div>
                </div>
              </details>
              <Panel className="space-y-3 p-4">
                <div className="text-[13px] font-medium">Ask for a part of the video</div>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (query.trim().length >= 2) findMoments.mutate(query.trim());
                  }}
                >
                  <label htmlFor="find-q" className="sr-only">
                    Describe the part you want
                  </label>
                  <Input id="find-q" placeholder="e.g. the part about pricing · from 12:30 to 14:10 · the last 2 minutes, cut the first half" value={query} onChange={(e) => setQuery(e.target.value)} disabled={a.status !== "ready"} />
                  <Button type="submit" variant="secondary" loading={findMoments.isPending} disabled={query.trim().length < 2 || a.status !== "ready"}>
                    <Search /> Find
                  </Button>
                </form>
                {askLines && (
                  <div className="space-y-1 text-xs" data-testid="ask-result">
                    {askLines.understood.map((u) => (
                      <p key={u} className="text-muted">
                        {u}
                      </p>
                    ))}
                    {askLines.notes.map((n) => (
                      <p key={n} className="text-warning">
                        {n}
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Button variant="secondary" size="sm" loading={renderAllServer.isPending} disabled={a.status !== "ready" || !(moments.data ?? []).some((c) => c.status !== "rejected")} onClick={renderAll}>
                    <Cpu /> Render all clips
                  </Button>
                  {!a.source_local &&
                    (hasRendered ? (
                      // The server streams the ZIP and names it, so the browser saves it straight to disk instead of holding it in memory.
                      <Button asChild variant="ghost" size="sm">
                        <a href={`/api/media/${id}/exports.zip`} download title="Only clips already rendered are included">
                          <Download /> Download rendered clips as ZIP
                        </a>
                      </Button>
                    ) : (
                      <span className="text-xs text-subtle">ZIP download is available once a clip has rendered on the server.</span>
                    ))}
                  <span className="text-xs text-subtle">
                    Renders in {bestPreset?.label ?? "the best resolution"}.{!a.source_local && hasRendered && " The ZIP holds only clips already rendered."}
                  </span>
                </div>
              </Panel>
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
                    disabled={inOut.start == null || inOut.end == null || inOut.end <= inOut.start || !clipTitle.trim()}
                    onClick={() => createClip.mutate({ start: inOut.start!, end: inOut.end!, title: clipTitle.trim() })}
                  >
                    <Clapperboard /> Create &amp; edit
                  </Button>
                </div>
              </Panel>
              {moments.isLoading ? null : suggested.length === 0 ? (
                <EmptyState
                  compact
                  icon={Sparkles}
                  title={processing ? "Finding the best moments…" : "No suggestions yet"}
                  description={processing ? "Suggestions appear here as soon as the ranking step finishes." : a.status === "ready" ? "Everything has been reviewed or dismissed. Regenerate suggestions from the ••• menu." : "Process the source to rank clip-worthy moments using the transcript, scenes and audio."}
                />
              ) : (
                <ul id="suggested-moments" className="scroll-mt-24 space-y-3">
                  {suggested.map((c, i) => (
                    <li key={c.id} className="group rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-border-strong">
                      <div className="flex flex-wrap items-start gap-4">
                        <div className="display-md w-10 shrink-0 pt-0.5 text-center text-[1.9rem] text-foreground/80 tabular">{String(i + 1).padStart(2, "0")}</div>
                        <div className="min-w-0 flex-1 basis-60">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em]">{c.title}</h3>
                            {c.rank_method && (
                              <Tooltip content={c.rank_method.startsWith("semantic") ? `Ranked by a local sentence-embedding model (${c.rank_method.slice(9)}): topic coherence, hook strength, takeaway value, boundaries and delivery.` : "Ranked by transparent rules (no transcript or model unavailable)."}>
                                <Badge tone={c.rank_method.startsWith("semantic") ? "accent" : "neutral"}>{c.rank_method.startsWith("semantic") ? "AI semantic" : "Rule-based"}</Badge>
                              </Tooltip>
                            )}
                          </div>
                          <p className="mt-0.5 text-[13px] text-muted">{c.reason}</p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-subtle">
                            <span className="timecode rounded-full border border-border px-2 py-0.5">
                              {formatDuration(c.start_s)} – {formatDuration(c.end_s)} · {Math.round(c.end_s - c.start_s)}s
                            </span>
                            <ViralBadge viral={c.viral} />
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => seek(c.start_s, true, c.end_s)}>
                            <Play /> Preview
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => dismiss.mutate(c.id)}>
                            Dismiss
                          </Button>
                          <Button variant="primary" size="sm" loading={accept.isPending && accept.variables === c.id} onClick={() => accept.mutate(c.id)}>
                            Edit clip
                          </Button>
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
                canEdit
                canImport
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
                            <img src={`/api/media/${id}/scenes/${s.id}/thumbnail`} alt={`Scene ${s.idx + 1}`} loading="lazy" className="size-full object-cover" />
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
            <PanelHeader title="Processing pipeline" description={localTask && localTask.stage !== "done" ? localTask.detail : activeJob ? activeJob.stage : a.status === "ready" ? "All steps complete" : a.source_local ? "Runs on your GPU and CPU" : "Runs locally on this machine"} />
            <ol className="p-2">
              {(a.source_local ? STEP_ORDER.filter((s) => s === "transcribe" || s === "suggest") : STEP_ORDER).map((s) => {
                const st = state[s];
                const localRunning = !!localTask && localTask.stage !== "done" && localTask.stage !== "error";
                const status: string = localRunning && (s === "transcribe" ? localTask.stage !== "saving" : localTask.stage === "saving") ? "running" : (st?.status ?? "pending");
                return (
                  <li key={s} className="relative flex gap-3 rounded-lg px-3 py-2.5 before:absolute before:bottom-[-0.6rem] before:left-[1.22rem] before:top-[1.9rem] before:w-px before:bg-border last:before:hidden">
                    <StepIcon status={status} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">{STEP_LABELS[s]}</div>
                      <div className={cn("truncate text-xs", status === "failed" ? "text-danger" : "text-muted")} title={st?.detail}>
                        {status === "running" && localTask && s === "transcribe" ? localTask.detail : st?.detail || (status === "pending" ? "Waiting" : "")}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {localTask && localTask.stage !== "done" && (
              <div className="border-t border-border px-5 py-3">
                {localTask.stage === "error" ? (
                  <p className="text-xs text-danger">{localTask.error}</p>
                ) : (
                  <>
                    <div className="mb-1.5 flex justify-between text-xs text-muted">
                      <span>On this device</span>
                      <span className="tabular">{Math.round(localTask.fraction * 100)}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${localTask.fraction * 100}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-muted" aria-live="polite">
                      {localTask.detail}
                      {localTask.etaS != null && localTask.etaS > 3 && ` · about ${formatDuration(localTask.etaS)} left`}
                    </p>
                    <p className="mt-1 text-[11.5px] text-subtle">Keep this tab open. You can browse other pages meanwhile.</p>
                  </>
                )}
              </div>
            )}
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
                <Button size="sm" variant="secondary" onClick={() => run.mutate({})}>
                  <RefreshCw /> Resume from failed step
                </Button>
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <h2 className="mb-1 text-sm font-semibold">Technical details</h2>
            <dl className="divide-y divide-border">
              <KeyValue label="Resolution">{a.width && a.height ? `${a.width}×${a.height}` : "—"}</KeyValue>
              <KeyValue label="Frame rate">{a.fps ? `${a.fps} fps` : "—"}</KeyValue>
              <KeyValue label="Video codec">{a.video_codec ?? "—"}</KeyValue>
              <KeyValue label="Audio">{a.has_audio ? (a.audio_codec ?? "yes") : "none"}</KeyValue>
              <KeyValue label={a.source_local ? "Added" : "Uploaded"}>{formatDate(a.created_at)}</KeyValue>
              <KeyValue label={a.source_local ? "Stored" : "SHA-256"}>
                {a.source_local ? <span className="text-muted">On your computer only</span> : <code className="break-all font-mono text-[11px] text-muted">{a.sha256}</code>}
              </KeyValue>
            </dl>
          </Panel>
        </aside>
      </div>

      <EditMetaDialog asset={a} open={editing} onOpenChange={setEditing} />
      <UploadDialog open={addFromDevice} onOpenChange={setAddFromDevice} projectId={a.project_id} />
      <HelperOfferDialog open={helperOffer} onOpenChange={dismissHelperOffer} />
    </>
  );
}

/** The whole recording as one bar: suggested moments in red, your own clips in white, the playhead in between.
 *  Click a moment to play just that range; click anywhere else to jump there. */
function MomentStrip({ duration, playhead, suggested, clips, onSeek, onPlay }: { duration: number; playhead: number; suggested: Clip[]; clips: Clip[]; onSeek: (t: number) => void; onPlay: (c: Clip) => void }) {
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / duration) * 100))}%`;
  const ticks = Math.min(8, Math.max(2, Math.floor(duration / 15)));
  return (
    <div className="border-t border-border/70 px-4 pb-4 pt-3">
      <div className="mb-2 flex items-center justify-between text-[11.5px] text-subtle">
        <span className="label flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-accent" /> {suggested.length} suggested
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-foreground" /> {clips.length} yours
          </span>
        </span>
        <span className="timecode">{formatDuration(playhead, true)}</span>
      </div>
      <div
        role="group"
        aria-label="Moments across the recording"
        className="ticks relative h-12 cursor-pointer overflow-hidden rounded-xl border border-border bg-surface-2 [background-position:0_100%] [background-repeat:repeat-x] [background-size:12px_8px]"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          const r = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - r.left) / r.width) * duration);
        }}
      >
        {clips.map((c) => (
          <Link key={c.id} href={`/editor/${c.id}`} title={c.title} aria-label={`Open ${c.title} in the editor`} className="absolute inset-y-1.5 rounded-md border border-foreground/70 bg-foreground/15 transition-colors hover:bg-foreground/30" style={{ left: pct(c.start_s), width: pct(c.end_s - c.start_s) }} />
        ))}
        {suggested.map((c, i) => (
          <button
            key={c.id}
            type="button"
            title={c.title}
            aria-label={`Play suggested moment ${i + 1}: ${c.title}`}
            onClick={() => onPlay(c)}
            className="absolute inset-y-1.5 rounded-md border border-accent bg-accent/25 text-left transition-colors hover:bg-accent/45"
            style={{ left: pct(c.start_s), width: pct(c.end_s - c.start_s) }}
          >
            <span className="timecode absolute left-1 top-0.5 text-[9.5px] text-accent-strong">{String(i + 1).padStart(2, "0")}</span>
          </button>
        ))}
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: pct(playhead) }} />
      </div>
      <div className="timecode relative mt-1.5 h-3 text-[10px] text-subtle" aria-hidden>
        {Array.from({ length: ticks + 1 }).map((_, i) => (
          <span key={i} className={cn("absolute", i === 0 ? "" : i === ticks ? "-translate-x-full" : "-translate-x-1/2")} style={{ left: `${(i / ticks) * 100}%` }}>
            {formatDuration((duration * i) / ticks)}
          </span>
        ))}
      </div>
    </div>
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
  const save = useApiMutation<{ id: string; text: string }, unknown>((v) => api.patch(`/media/${assetId}/transcript/segments/${v.id}`, { text: v.text }), {
    success: "Line updated",
    invalidate: [["transcript"]],
    onSuccess: () => setEditingId(null),
  });
  // Stable callbacks so each row only re-renders when its own props change (the playhead moves several times a second).
  const seekRef = useRef(onSeek);
  useEffect(() => {
    seekRef.current = onSeek;
  });
  const seekStable = useCallback((t: number) => seekRef.current(t), []);
  const startEdit = useCallback((id: string, current: string) => (setEditingId(id), setText(current)), []);
  const cancelEdit = useCallback(() => setEditingId(null), []);
  const saveMutate = save.mutate;
  const saveLine = useCallback((id: string, value: string) => value.trim() && saveMutate({ id, text: value.trim() }), [saveMutate]);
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
          {(["srt", "vtt", "txt"] as const).map((ext) => (
            <Button key={ext} asChild variant="secondary" size="sm">
              <a href={`/api/media/${assetId}/transcript.${ext}`} download>
                {ext.toUpperCase()}
              </a>
            </Button>
          ))}
          <Button asChild variant="secondary" size="sm" title="A timeline for Premiere Pro or DaVinci Resolve (File > Import > XML). Link the original video once when asked.">
            <a href={`/api/media/${assetId}/timeline.xml`} download>
              Editor timeline (XML)
            </a>
          </Button>
        </div>
      </div>
      <Panel>
        <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto">
          {transcript.segments.map((s) => (
            <TranscriptRow
              key={s.id}
              seg={s}
              active={playhead >= s.start_s && playhead < s.end_s}
              editing={editingId === s.id}
              text={editingId === s.id ? text : ""}
              saving={save.isPending}
              canEdit={canEdit}
              onSeek={seekStable}
              onEdit={startEdit}
              onText={setText}
              onSave={saveLine}
              onCancel={cancelEdit}
            />
          ))}
        </ul>
      </Panel>
    </div>
  );
}

type Seg = Transcript["segments"][number];

/** One transcript line. Memoised, and skipped by layout while off screen, so an hour of lines costs almost nothing during playback. */
const TranscriptRow = memo(function TranscriptRow({
  seg,
  active,
  editing,
  text,
  saving,
  canEdit,
  onSeek,
  onEdit,
  onText,
  onSave,
  onCancel,
}: {
  seg: Seg;
  active: boolean;
  editing: boolean;
  text: string;
  saving: boolean;
  canEdit: boolean;
  onSeek: (t: number) => void;
  onEdit: (id: string, current: string) => void;
  onText: (v: string) => void;
  onSave: (id: string, value: string) => void;
  onCancel: () => void;
}) {
  return (
    <li className={cn("flex gap-3 px-4 py-2.5 [contain-intrinsic-size:auto_44px] [content-visibility:auto]", active && "bg-accent/[0.07]")}>
      <button onClick={() => onSeek(seg.start_s)} className="timecode w-12 shrink-0 pt-0.5 text-left text-xs text-accent-strong hover:underline" aria-label={`Jump to ${formatDuration(seg.start_s)}`}>
        {formatDuration(seg.start_s)}
      </button>
      {editing ? (
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(seg.id, text);
          }}
        >
          <Input autoFocus value={text} onChange={(e) => onText(e.target.value)} aria-label="Edit transcript line" onKeyDown={(e) => e.key === "Escape" && onCancel()} />
          <Button type="submit" size="sm" variant="primary" loading={saving}>
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </form>
      ) : (
        <>
          <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed">{seg.text}</p>
          {canEdit && (
            <Button variant="ghost" size="icon-sm" aria-label="Edit line" title="Edit line (also updates burned-in subtitles in future exports)" onClick={() => onEdit(seg.id, seg.text)}>
              <Pencil />
            </Button>
          )}
        </>
      )}
    </li>
  );
});

/* ================================================================ Edit metadata */
function EditMetaDialog({ asset, open, onOpenChange }: { asset: Asset; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [title, setTitle] = useState(asset.title);
  const [desc, setDesc] = useState(asset.description);
  const [tags, setTags] = useState(asset.tags.join(", "));
  const save = useApiMutation<void, Asset>(
    () => api.patch(`/media/${asset.id}`, { title: title.trim(), description: desc, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }),
    { success: "Details saved", onSuccess: () => onOpenChange(false) },
  );
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) { setTitle(asset.title); setDesc(asset.description); setTags(asset.tags.join(", ")); } onOpenChange(o); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit details</DialogTitle>
          <DialogDescription>The file itself and its checksum can&apos;t be changed.</DialogDescription>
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
