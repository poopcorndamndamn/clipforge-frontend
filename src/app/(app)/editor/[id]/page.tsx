"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Captions, Check, Cpu, Crop, Download, Eye, Film, Loader2, Pause, Play, Repeat, ScanSearch, Scissors, SkipBack, Trash2, Type, Wand2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ErrorState, KeyValue, PageSkeleton, Panel, useCrumb } from "@/components/app/page-bits";
import { useAutosave } from "@/components/app/autosave";
import { Timeline } from "@/components/app/timeline";
import { CaptionPreview } from "@/components/app/caption-preview";
import { ExtrasPanel } from "@/components/app/extras-panel";
import { PolishPanel, PostPackPanel } from "@/components/app/polish-panel";
import { ScoreCard } from "@/components/app/score-card";
import { ViralBadge } from "@/components/app/viral-meter";
import { CoverMaker } from "@/components/app/cover-maker";
import { LayoutCloseUp } from "@/components/app/layout-close-up";
import { LayoutPicker } from "@/components/app/layout-picker";
import { StylePresetsPanel } from "@/components/app/style-presets-panel";
import { ReviseBox } from "@/components/app/revise-box";
import { VariationsPanel } from "@/components/app/variations-panel";
import { useCaptionCatalog } from "@/lib/caption-catalog";
import { ANIMATIONS, HIGHLIGHT_COLORS, type CaptionLine, lineAt, styleChoices } from "@/lib/captions";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress, Slider, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tooltip } from "@/components/ui/menus";
import { api, ApiError, isNotFound } from "@/lib/api";
import { blockingReason, detectCaps, type DeviceCaps } from "@/lib/local/capabilities";
import { useVideoSource } from "@/lib/local/use-video-source";
import { useLocalWork } from "@/lib/local/work";
import { useLiveFinds } from "@/lib/local/use-live-finds";
import { DetectionBoxes } from "@/components/app/detection-boxes";
import type { FrameFinds } from "@/lib/local/faces";
import { ASPECTS, EXPORT_STATUS } from "@/lib/constants";
import { type FocusTrack, activeTrack, focusAt } from "@/lib/framing";
import { acknowledgeSave, mergeServerDraft } from "@/lib/editor-draft";
import { shortcutBlocked } from "@/lib/editor-keys";
import { type Layout, effectiveLayout, isLayout, previewPanels } from "@/lib/layouts";
import { cropFractions, focusFromPointer } from "@/lib/reframe";
import { useApiMutation, useApiQuery, useSession } from "@/lib/session";
import type { Asset, Clip, Cue, Export, Preset, Scene } from "@/lib/types";
import { CaptionEditor } from "@/components/app/caption-editor";
import { CARD_BASE_STYLE, CARD_FONT_FAMILY, type CaptionLook, cardBoxColor, cardTextOn, useCaptionLook, useDefaultLook } from "@/lib/caption-look";
import { cn, clamp, formatBytes, formatDuration, relativeTime } from "@/lib/utils";

// The playhead changes several times a second while playing; these panels don't depend on it, so they skip those renders.
const ExtrasPanelM = memo(ExtrasPanel);
const PolishPanelM = memo(PolishPanel);
const PostPackPanelM = memo(PostPackPanel);
const ScoreCardM = memo(ScoreCard) as typeof ScoreCard;
const StylePresetsPanelM = memo(StylePresetsPanel);

type Draft = Pick<Clip, "title" | "start_s" | "end_s" | "aspect_ratio" | "reframe_mode" | "focus_x" | "focus_y" | "zoom" | "subtitles_enabled" | "subtitle_position" | "subtitle_size" | "title_overlay" | "caption_style" | "caption_opts">;
const FIELDS: (keyof Draft)[] = ["title", "start_s", "end_s", "aspect_ratio", "reframe_mode", "focus_x", "focus_y", "zoom", "subtitles_enabled", "subtitle_position", "subtitle_size", "title_overlay", "caption_style", "caption_opts"];
const draftOf = (clip: Clip) => Object.fromEntries(FIELDS.map((k) => [k, clip[k]])) as Draft;
const layoutOf = (mode: string): Layout => (isLayout(mode) ? mode : "crop");

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => e && setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function ClipEditorPage() {
  const { id } = useParams<{ id: string }>();
  return <ClipEditor key={id} id={id} />;
}

function ClipEditor({ id }: { id: string }) {
  const router = useRouter();
  const captionCatalog = useCaptionCatalog();
  const captionChoices = useMemo(() => styleChoices(captionCatalog.styles), [captionCatalog.styles]);
  const { user } = useSession();
  const qc = useQueryClient();
  const clipQ = useApiQuery<Clip>(["clip", id], `/clips/${id}`);
  const clip = clipQ.data;
  const assetId = clip?.asset_id;
  const assetQ = useApiQuery<Asset>(["media", assetId], assetId ? `/media/${assetId}` : null);
  const scenesQ = useApiQuery<Scene[]>(["scenes", assetId], assetId ? `/media/${assetId}/scenes` : null);
  const [liveCues, setLiveCues] = useState<Cue[]>([]);
  const presetsQ = useApiQuery<Preset[]>(["presets"], "/export-presets", { staleTime: Infinity });
  const layoutQ = useApiQuery<{ lines: CaptionLine[] }>(["caption-layout", id, clip?.updated_at], clip ? `/clips/${id}/caption-layout` : null);
  const exportsQ = useApiQuery<Export[]>(["exports", "clip", id], `/exports?clip_id=${id}`, {
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "queued" || e.status === "rendering") ? 1200 : false),
  });
  useCrumb(isNotFound(clipQ.error) ? "Not found" : clip?.title);

  const asset = assetQ.data;
  const canEdit = true;
  const [look, setLook] = useCaptionLook(clip?.id);
  const [cardDefault, setCardDefault] = useDefaultLook();
  const work = useLocalWork();
  const source = useVideoSource(asset);
  const [caps, setCaps] = useState<DeviceCaps | null>(null);
  useEffect(() => void detectCaps().then(setCaps), []);
  const deviceOk = !!caps && !blockingReason(caps);
  const [renderOn, setRenderOn] = useState<"device" | "server">("device");
  // Device-only videos can only be rendered here; uploaded ones can use either.
  const onDevice = !!asset?.source_local || (deviceOk && renderOn === "device");

  // ---- local draft with debounced autosave --------------------------------------------------
  const [draft, setDraft] = useState<Draft | null>(null);
  const loadedFor = useRef<string | null>(null);
  const synced = useRef<Draft | null>(null); // the server's copy the draft last took in

  // Edits are queued per clip and saved after 600 ms of quiet. They are also flushed when the tab is hidden or the page is
  // left (keepalive request), the browser asks before closing while one is unsaved, and a failure stays on screen until it is retried.
  const { queue: saves, state: saveState } = useAutosave<Draft>({
    send: async (clipId, patch) => {
      const key = ["u", user.id, "clip", clipId];
      const updated = await api.patch<Clip>(`/clips/${clipId}`, patch);
      await qc.cancelQueries({ queryKey: key });
      // Only what was sent counts as seen: a change made on the server meanwhile (Auto-polish) still has to reach the draft.
      synced.current = acknowledgeSave(synced.current ?? draftOf(updated), draftOf(updated), patch);
      // Keep the cached clip current: dependent queries (captions in range) key off `updated_at`.
      qc.setQueryData(key, updated);
    },
    sendOnExit: (clipId, patch) => {
      fetch(`/api/clips/${clipId}`, {
        method: "PATCH",
        keepalive: true,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }).catch((e: unknown) => console.warn("Could not save the last edits while leaving the page", e));
    },
    onFailure: (_clipId, e) => toast.error(e instanceof ApiError ? e.message : "Couldn't reach the server. Your edits are kept here: check your connection, then use Retry."),
  });
  /** Saves what is waiting. Throws when it could not, so an export or reframe never runs on edits the server has not seen. */
  const saveNow = useCallback(async () => {
    if (!(await saves.flush())) throw new Error("Your latest edits are not saved yet. Check your connection, then try again.");
    return qc.getQueryData<Clip>(["u", user.id, "clip", id]);
  }, [saves, qc, user.id, id]);

  // A link click (back to the video, the side menu, the top bar) while an edit could not be saved asks first instead of dropping it.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (saves.current !== "error") return;
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [saves]);

  useEffect(() => {
    if (!clip) return;
    const next = draftOf(clip);
    const before = synced.current;
    synced.current = next;
    if (loadedFor.current !== clip.id || !before) {
      loadedFor.current = clip.id;
      setDraft(next);
      return;
    }
    // The same clip changed on the server (a style, Auto-polish, a note, a refetch): show it, but keep edits not saved yet.
    const unsaved = saves.unsaved(clip.id);
    setDraft((d) => (d ? mergeServerDraft(d, before, next, unsaved) : next));
  }, [clip, saves]);

  const update = useCallback(
    (patch: Partial<Draft>) => {
      if (!canEdit) return;
      setDraft((d) => (d ? { ...d, ...patch } : d));
      saves.update(id, patch);
    },
    [canEdit, saves, id],
  );

  // ---- player ------------------------------------------------------------------------------------
  const video = useRef<HTMLVideoElement>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [view, setView] = useState<"reframed" | "source">("reframed");
  const [showFinds, setShowFinds] = useState(true);
  const live = useLiveFinds(video, view === "source" && showFinds && !!source.previewUrl);
  const startRef = useRef(0);
  const endRef = useRef(0);
  const loopRef = useRef(true);
  const cutsRef = useRef<number[][]>([]);
  // Event handlers (keyboard, timeupdate) read the latest values through refs, synced after each render.
  useEffect(() => {
    startRef.current = draft?.start_s ?? 0;
    endRef.current = draft?.end_s ?? 0;
    loopRef.current = loop;
    cutsRef.current = clip?.edits?.cuts ?? [];
  }, [draft?.start_s, draft?.end_s, loop, clip?.edits]);

  const seek = useCallback((t: number) => {
    if (video.current) video.current.currentTime = t;
    setPlayhead(t);
  }, []);
  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime < startRef.current || v.currentTime >= endRef.current - 0.05) v.currentTime = startRef.current;
      void v.play();
    } else v.pause();
  }, []);

  useEffect(() => {
    if (draft && video.current && !video.current.dataset.init) {
      video.current.dataset.init = "1";
      video.current.currentTime = draft.start_s;
      setPlayhead(draft.start_s);
    }
  }, [draft, asset]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (shortcutBlocked(e, e.target instanceof HTMLElement ? e.target : document.body)) return;
      const v = video.current;
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "i" && v && canEdit) update({ start_s: clamp(v.currentTime, 0, endRef.current - 1) });
      else if (e.key === "o" && v && canEdit) update({ end_s: clamp(v.currentTime, startRef.current + 1, asset?.duration_s ?? 1e9) });
      else if (e.key === "l") setLoop((l) => !l);
      else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && v) {
        e.preventDefault();
        const step = (e.shiftKey ? 1 : 0.1) * (e.key === "ArrowLeft" ? -1 : 1);
        seek(clamp(v.currentTime + step, 0, v.duration || 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, seek, update, canEdit, asset?.duration_s]);

  // ---- export panel state --------------------------------------------------------------------
  const [presetId, setPresetId] = useState<string>("");
  const [previewExport, setPreviewExport] = useState<Export | null>(null);

  const presets = useMemo(() => (presetsQ.data ?? []).filter((p) => p.aspect === draft?.aspect_ratio).sort((a, b) => b.width - a.width), [presetsQ.data, draft?.aspect_ratio]);
  useEffect(() => {
    if (presets.length && !presets.some((p) => p.id === presetId)) setPresetId(presets[0]!.id); // the sharpest resolution first: 1080p
  }, [presets, presetId]);

  const requestExport = useApiMutation<void, Export | null>(
    async () => {
      const confirmed = await saveNow();
      if (!onDevice) return api.post<Export>("/exports", { clip_id: id, preset: presetId });
      if (!clip) return null;
      const preset = presetsQ.data?.find((p) => p.id === presetId);
      if (!preset) throw new Error("Choose a preset first.");
      if (caps && blockingReason(caps)) throw new Error(blockingReason(caps)!);
      let src = source.src;
      if (!src) {
        const r = await source.chooseFile();
        if (!r.ok || !r.file) {
          if (r.message) throw new Error(r.message);
          return null; // the user closed the file picker
        }
        src = { kind: "file", file: r.file };
      }
      work.startRender(confirmed ?? clip, preset, src);
      return null;
    },
    {
      success: (out) => (out ? "Render queued. Your MP4 appears below as soon as it finishes." : "Rendering on your device. The MP4 saves to your downloads when it finishes."),
      invalidate: [["exports"], ["jobs"], ["dashboard"]],
    },
  );
  // The camera path to play while previewing: only while the crop is still the one the analysis made.
  const manualCrop = !!clip && !!draft && (draft.focus_x !== clip.focus_x || draft.focus_y !== clip.focus_y || draft.zoom !== clip.zoom);
  const followTrack = useMemo(() => activeTrack(clip?.framing, draft?.reframe_mode ?? "crop", manualCrop), [clip?.framing, draft?.reframe_mode, manualCrop]);
  // The change is stored by the server already: it goes into the cache, and from there into the draft without queueing a save
  // (saving a crop value would count as the owner taking the crop into their own hands).
  const adopt = useCallback(
    (c: Clip) => {
      if (synced.current && c.caption_style !== synced.current.caption_style) setLook(null); // a new caption style replaces Card
      qc.setQueryData(["u", user.id, "clip", id], c);
    },
    [qc, user.id, id, setLook],
  );
  // Applying a style means its captions, so Card (which this app draws over any style) steps aside.
  const adoptStyle = useCallback(
    (c: Clip) => {
      adopt(c);
      setLook(null);
    },
    [adopt, setLook],
  );
  const dropCardLook = useCallback(() => setLook(null), [setLook]);
  const autoReframe = useApiMutation<void, Clip>(
    async () => {
      await saveNow();
      if (asset?.source_local) {
        // The video stays on this device, so the faces are found here and only their positions go to the server.
        let src = source.src;
        if (!src) {
          const r = await source.chooseFile();
          if (!r.ok || !r.file) throw new Error(r.message ?? "Select the video file so Hilitr can look for the speaker on your device.");
          src = { kind: "file", file: r.file };
        }
        return work.findSpeaker(clip!, src);
      }
      return api.post<Clip>(`/clips/${id}/auto-reframe`);
    },
    {
      success: (c) => {
        const action = c.framing?.method === "subject";
        return c.framing?.mode === "follow" ? (action ? "Following the main action" : "Following the speaker") : c.framing?.mode === "static" ? (action ? "Centred on the main action" : "Centred on the speaker") : "Nothing stood out: kept a steady centre crop";
      },
      invalidate: [["clip"]],
      onSuccess: adopt,
    },
  );
  const polishClip = useApiMutation<void, Clip>(
    async () => {
      await saveNow();
      return api.post<Clip>(`/clips/${id}/polish`);
    },
    {
      success: "Cut tidied: it now starts and ends on a full sentence",
      invalidate: [["clip"], ["caption-layout"], ["captions"]],
      onSuccess: (c) => {
        adopt(c);
        seek(c.start_s);
      },
    },
  );
  const stopFollowing = useApiMutation<void, Clip>(async () => {
    await saveNow();
    return api.patch<Clip>(`/clips/${id}`, { follow_speaker: false });
  }, { success: "Stopped following. The crop stays where it is", invalidate: [["clip"]], onSuccess: adopt });
  const opts = (draft?.caption_opts ?? {}) as { chunk?: number; highlight?: string; animation?: string; emoji?: boolean };
  const setOpt = (key: string, value: unknown) => {
    const next: Record<string, unknown> = { ...opts };
    if (value === undefined) delete next[key];
    else next[key] = value;
    update({ caption_opts: Object.keys(next).length ? next : null });
  };
  const removeExport = useApiMutation<string>((exportId) => api.del(`/exports/${exportId}`), { invalidate: [["exports"]] });
  const liveRender = work.tasks.some((t) => t.kind === "render" && t.href === `/editor/${id}` && t.stage !== "done" && t.stage !== "error");

  if (clipQ.error) return <ErrorState error={clipQ.error} onRetry={clipQ.refetch} title="Clip unavailable" back={{ href: "/editor", label: "Back to your clips" }} />;
  if (!clip || !draft || !asset) return <PageSkeleton />;
  const duration = asset.duration_s ?? 1;
  const clipLen = draft.end_s - draft.start_s;
  const aspect = ASPECTS.find((a) => a.value === draft.aspect_ratio)!;
  const sceneRanges = (scenesQ.data ?? []).map((s) => ({ start: s.start_s, end: s.end_s }));
  const exportsList = exportsQ.data ?? [];
  const isStale = (e: Export) => e.local && e.status === "rendering" && !liveRender; // the tab was closed mid-render
  const activeRender = exportsList.some((e) => (e.status === "queued" || e.status === "rendering") && !isStale(e));

  const jump = (section: string) => document.getElementById(`insp-${section}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="-mt-2 space-y-5">
      <Dialog open={leaveTo !== null} onOpenChange={(o) => !o && setLeaveTo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>Your latest edits to this clip could not be saved yet. If you leave now they are lost.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                const to = leaveTo;
                setLeaveTo(null);
                if (to) router.push(to);
              }}
            >
              Leave anyway
            </Button>
            <Button
              variant="primary"
              autoFocus
              onClick={() => {
                setLeaveTo(null);
                void saves.flush();
              }}
            >
              Stay and retry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* toolbar: where the clip came from, its title, save state, score, and the way to export */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link href={`/media/${asset.id}`} className="inline-flex max-w-[16rem] items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[12.5px] text-muted transition-colors hover:border-border-strong hover:text-foreground">
          <ArrowLeft className="size-3.5 shrink-0" />
          <span className="truncate">from {asset.title}</span>
        </Link>
        <div className="min-w-0 flex-1 basis-64">
          <label htmlFor="clip-title" className="sr-only">
            Clip title
          </label>
          <input
            id="clip-title"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            disabled={!canEdit}
            maxLength={200}
            className="display-md w-full truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-[clamp(1.4rem,2.1vw,1.9rem)] hover:border-border focus:border-accent focus:outline-none disabled:opacity-100"
          />
        </div>
        <SaveIndicator state={saveState} canEdit={canEdit} onRetry={() => void saves.flush()} />
        {clip.viral && (
          <button type="button" onClick={() => jump("hit")} className="rounded-full transition-opacity hover:opacity-80" aria-label={`Viral meter ${clip.viral.score.toFixed(1)} out of 10, open details`}>
            <ViralBadge viral={clip.viral} className="h-8 rounded-full px-3 text-[13px]" />
          </button>
        )}
        <Button variant="primary" onClick={() => jump("export")}>
          <Film /> Export
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          {/* the deck: player, transport and timeline in one dark stage */}
          <section aria-label="Preview and timeline" className="overflow-hidden rounded-[22px] border border-border bg-[#070707]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <Tabs value={view} onValueChange={(v) => setView(v as "reframed" | "source")}>
                <TabsList className="rounded-full border border-border bg-surface p-0.5">
                  <TabsTrigger value="reframed" className="h-8 rounded-full border-0 px-3.5 text-[13px] data-[state=active]:bg-foreground data-[state=active]:text-background">
                    <Eye className="size-4" /> Reframed {draft.aspect_ratio}
                  </TabsTrigger>
                  <TabsTrigger value="source" className="h-8 rounded-full border-0 px-3.5 text-[13px] data-[state=active]:bg-foreground data-[state=active]:text-background">
                    <Crop className="size-4" /> Source frame
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="reframed" forceMount className="hidden" />
                <TabsContent value="source" forceMount className="hidden" />
              </Tabs>
              {view === "source" && (
                <Button variant="ghost" size="sm" aria-pressed={showFinds} onClick={() => setShowFinds((v) => !v)} data-testid="toggle-detections">
                  <ScanSearch className="size-4" />
                  {showFinds ? (live.status === "loading" ? "Loading people finder…" : live.status === "unavailable" ? "People finder unavailable" : "Showing people & objects") : "Show people & objects"}
                </Button>
              )}
              <span className="label hidden items-center gap-2 text-subtle sm:flex">
                <span className={cn("size-1.5 rounded-full", playing ? "rec-dot" : "bg-border-strong")} />
                {playing ? "Playing" : "Preview approximates the final render"}
              </span>
            </div>
            <Stage
              asset={asset}
              src={source.previewUrl}
              onChooseFile={async () => {
                const r = await source.chooseFile();
                if (r.message) toast.error(r.message);
              }}
              video={video}
              draft={draft}
              aspect={aspect.ratio}
              view={view}
              cues={liveCues}
              lines={layoutQ.data?.lines ?? []}
              look={look}
              lookBox={cardBoxColor(opts.highlight)}
              playhead={playhead}
              track={followTrack}
              finds={showFinds ? live.finds : null}
              onFocus={(f) => update(f)}
              canEdit={canEdit}
              onTime={(t) => {
                setPlayhead(t);
                const v = video.current;
                const cut = v && !v.paused ? cutsRef.current.find(([a, b]) => a !== undefined && b !== undefined && t >= a && t < b) : undefined;
                if (v && cut?.[1] !== undefined) v.currentTime = cut[1]; // the preview skips what the render will cut
                if (v && !v.paused && t >= endRef.current) {
                  if (loopRef.current) {
                    v.currentTime = startRef.current;
                  } else {
                    v.pause();
                    v.currentTime = endRef.current;
                  }
                }
              }}
              onPlayState={setPlaying}
            />
            {/* transport */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-3 border-t border-border/70 px-4 py-3">
              <div className="flex items-center gap-2">
                <Tooltip content="Back to clip start">
                  <Button variant="ghost" size="icon" onClick={() => seek(draft.start_s)} aria-label="Go to clip start">
                    <SkipBack />
                  </Button>
                </Tooltip>
                <Tooltip content="Play / pause (Space)">
                  <Button variant="primary" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="size-12 p-0 [&_svg]:size-5">
                    {playing ? <Pause /> : <Play className="translate-x-px" />}
                  </Button>
                </Tooltip>
                <Tooltip content="Loop the clip range (L)">
                  <Button variant="ghost" size="icon" onClick={() => setLoop((l) => !l)} aria-pressed={loop} aria-label="Loop clip">
                    <Repeat className={loop ? "text-accent" : ""} />
                  </Button>
                </Tooltip>
              </div>
              <div className="timecode text-[15px]">
                <span className="text-foreground">{formatDuration(playhead, true)}</span>
                <span className="text-subtle"> / {formatDuration(duration)}</span>
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <Tooltip content="Move the start and end so the clip opens on the first word of a sentence and ends on the last, with no cut-off words">
                  <Button variant="secondary" size="sm" loading={polishClip.isPending} disabled={!canEdit} onClick={() => polishClip.mutate()}>
                    <Scissors /> Tidy cut
                  </Button>
                </Tooltip>
                <TimeField label="In" value={draft.start_s} min={0} max={draft.end_s - 1} disabled={!canEdit} onChange={(v) => update({ start_s: v })} onSet={() => update({ start_s: clamp(playhead, 0, draft.end_s - 1) })} />
                <TimeField label="Out" value={draft.end_s} min={draft.start_s + 1} max={duration} disabled={!canEdit} onChange={(v) => update({ end_s: v })} onSet={() => update({ end_s: clamp(playhead, draft.start_s + 1, duration) })} />
                <span className="timecode inline-flex h-8 items-center rounded-full bg-accent px-3 text-[12.5px] font-semibold text-on-accent">{clipLen.toFixed(1)}s</span>
              </div>
            </div>
            <div className="border-t border-border/70 px-4 pb-4 pt-3">
              <Timeline
                duration={duration}
                start={draft.start_s}
                end={draft.end_s}
                playhead={playhead}
                scenes={sceneRanges}
                disabled={!canEdit}
                onChange={(s, e) => update({ start_s: Math.round(s * 100) / 100, end_s: Math.round(e * 100) / 100 })}
                onSeek={seek}
              />
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-subtle">
                <span>Drag the handles to trim, the range to slide it, anywhere to scrub.</span>
                {[
                  ["Space", "play"],
                  ["I / O", "set in / out"],
                  ["← →", "step (Shift = 1s)"],
                  ["L", "loop"],
                ].map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <kbd className="timecode rounded-md border border-border-strong bg-surface px-1.5 py-0.5 text-[10.5px] text-muted">{k}</kbd>
                    {v}
                  </span>
                ))}
              </p>
            </div>
          </section>

          <CaptionEditor
            clipId={clip.id}
            clipStart={draft.start_s}
            clipEnd={draft.end_s}
            rangeKey={`${clip.updated_at}-${draft.aspect_ratio}`}
            playhead={playhead}
            canEdit={canEdit}
            onSeek={seek}
            onCuesChange={setLiveCues}
          />
        </div>

        {/* inspector: every section stays on the page; the rail jumps between them */}
        <aside className="space-y-4 xl:sticky xl:top-[4.5rem] xl:max-h-[calc(100vh-5.5rem)] xl:overflow-y-auto xl:overscroll-contain xl:pb-6 xl:pr-1">
          <InspectorRail onJump={jump} />

          <InspectorSection id="frame" index="01" title="Frame & reframe" icon={<Crop />}>
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-[13px] font-medium">Aspect ratio</div>
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Aspect ratio">
                  {ASPECTS.map((a) => (
                    <button
                      key={a.value}
                      role="radio"
                      aria-checked={draft.aspect_ratio === a.value}
                      disabled={!canEdit}
                      onClick={() => update({ aspect_ratio: a.value })}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-xs transition-colors disabled:opacity-50",
                        draft.aspect_ratio === a.value ? "border-foreground bg-foreground text-background" : "border-border text-muted hover:border-border-strong hover:text-foreground",
                      )}
                    >
                      <span className="block rounded-[3px] border-2 border-current" style={{ width: a.ratio >= 1 ? 22 : 22 * a.ratio, height: a.ratio >= 1 ? 22 / a.ratio : 22 }} />
                      <span className="timecode font-medium">{a.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <LayoutPicker value={layoutOf(draft.reframe_mode)} onChange={(v) => update({ reframe_mode: v })} sourceWidth={asset.width ?? null} sourceHeight={asset.height ?? null} disabled={!canEdit} />
              </div>
              {draft.reframe_mode !== "blur_fit" && (
                <div className="space-y-4">
                  <div className={cn("rounded-xl border p-3 text-xs", followTrack ? "border-accent/50 bg-accent/[0.07]" : "border-border bg-surface-2")} data-testid="framing-status">
                    {followTrack ? (
                      <p className="flex gap-2 text-foreground">
                        <span className="rec-dot mt-1 shrink-0" />
                        <span>
                          {clip.framing?.method === "subject"
                            ? "Nobody is speaking on screen, so the crop follows the main action (what stands out and moves) with a smooth pan. Moving the sliders or dragging the crop ends this."
                            : clip.framing?.method === "lips"
                              ? "Following whoever is speaking: their lip movement is matched to the voice, and the main action when nobody is. Moving the sliders or dragging the crop ends this."
                              : "Following the speaker with a smooth pan. Moving the sliders or dragging the crop ends this."}
                        </span>
                      </p>
                    ) : clip.framing && !manualCrop ? (
                      <p className="text-foreground">{clip.framing.note || "The crop keeps a steady position."}</p>
                    ) : (
                      <p className="text-muted">Press the button to find what to frame: it follows whoever is speaking (lip movement matched to the voice), or the main action when nobody is.</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" className="flex-1" loading={autoReframe.isPending} disabled={!canEdit} onClick={() => autoReframe.mutate()}>
                      <Crop /> {clip.framing ? "Look again" : "Find the speaker"}
                    </Button>
                    {followTrack && (
                      <Button variant="ghost" size="sm" loading={stopFollowing.isPending} disabled={!canEdit} onClick={() => stopFollowing.mutate()}>
                        Stop following
                      </Button>
                    )}
                  </div>
                  <SliderRow label="Horizontal focus" value={draft.focus_x} min={0} max={1} step={0.01} display={`${Math.round(draft.focus_x * 100)}%`} disabled={!canEdit} onChange={(v) => update({ focus_x: v })} />
                  <SliderRow label="Vertical focus" value={draft.focus_y} min={0} max={1} step={0.01} display={`${Math.round(draft.focus_y * 100)}%`} disabled={!canEdit} onChange={(v) => update({ focus_y: v })} />
                  <SliderRow label="Zoom" value={draft.zoom} min={1} max={3} step={0.05} display={`${draft.zoom.toFixed(2)}×`} disabled={!canEdit} onChange={(v) => update({ zoom: v })} />
                  <p className="text-xs text-subtle">Or switch to “Source frame” and drag the rectangle to position the crop yourself.</p>
                </div>
              )}
            </div>
          </InspectorSection>

          <div id="insp-styles" className="scroll-mt-16">
            <fieldset className="min-w-0" disabled={!canEdit}>
              <StylePresetsPanelM key={clip.id} clip={clip} onClipChange={adoptStyle} onBulkStyled={dropCardLook} saveFirst={saveNow} mediaId={clip.asset_id} />
            </fieldset>
          </div>

          <InspectorSection id="captions" index="02" title="Subtitles & title" icon={<Captions />}>
            <div className="space-y-4">
              <ToggleRow label="Burn in subtitles" hint="Uses the transcript lines in range" checked={draft.subtitles_enabled} disabled={!canEdit} onChange={(v) => update({ subtitles_enabled: v })} />
              {draft.subtitles_enabled && (
                <>
                  <div>
                    <div className="mb-2 text-[13px] font-medium" id="sub-style-label">
                      Caption style
                    </div>
                    <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-labelledby="sub-style-label">
                      {[...captionChoices, { value: "card", label: "Card", hint: "The website look: heavy capitals, the key phrase in a colour box. Drawn by this app." }].map((c) => {
                        const isCard = c.value === "card";
                        const on = isCard ? look === "card" : look !== "card" && draft.caption_style === c.value;
                        return (
                          <button
                            key={c.value}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            title={c.hint}
                            disabled={!canEdit}
                            onClick={() => {
                              if (isCard) {
                                setLook("card");
                                if (draft.caption_style !== CARD_BASE_STYLE) update({ caption_style: CARD_BASE_STYLE });
                              } else {
                                setLook(null);
                                update({ caption_style: c.value });
                              }
                            }}
                            className={cn("group overflow-hidden rounded-xl border text-left transition-colors disabled:opacity-50", on ? "border-foreground" : "border-border hover:border-border-strong")}
                          >
                            <StyleSpecimen style={c.value} box={cardBoxColor(opts.highlight)} />
                            <span className={cn("flex items-center justify-between px-2.5 py-1.5 text-[12px] font-semibold", on ? "bg-foreground text-background" : "text-muted group-hover:text-foreground")}>
                              {c.label}
                              {isCard && <span className={cn("label text-[9px]", on ? "text-background/70" : "text-accent")}>New</span>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-xs text-subtle">
                      {look === "card"
                        ? "Card: heavy capitals with the key phrase in a colour box. The highlight colour below sets the box. Renders on this device; server renders use Viral."
                        : captionChoices.find((c) => c.value === draft.caption_style)?.hint}
                    </p>
                    {look === "card" && (
                      <div className="mt-3">
                        <ToggleRow label="Use Card for all my clips" hint="New and untouched clips start in Card on this device. Clips you set to another style keep it." checked={cardDefault} onChange={setCardDefault} />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="mb-2 text-[13px] font-medium" id="sub-color-label">
                      Highlight colour
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="sub-color-label">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={!opts.highlight}
                        disabled={!canEdit}
                        onClick={() => setOpt("highlight", undefined)}
                        className={cn("h-8 rounded-full border px-3 text-[12px] transition-colors", !opts.highlight ? "border-foreground text-foreground" : "border-border text-muted hover:text-foreground")}
                      >
                        Style default
                      </button>
                      {HIGHLIGHT_COLORS.filter((c) => c.value !== "auto").map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          role="radio"
                          aria-checked={opts.highlight === c.value}
                          aria-label={c.label}
                          title={c.label}
                          disabled={!canEdit}
                          onClick={() => setOpt("highlight", c.value)}
                          className={cn("size-8 rounded-full border-2 transition-transform hover:scale-110", opts.highlight === c.value ? "border-foreground" : "border-transparent")}
                          style={{ background: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Words per line" htmlFor="sub-chunk">
                      <Select value={String(opts.chunk ?? "default")} onValueChange={(v) => setOpt("chunk", v === "default" ? undefined : Number(v))} disabled={!canEdit}>
                        <SelectTrigger id="sub-chunk">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">Style default</SelectItem>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <SelectItem key={n} value={String(n)}>
                              {n} word{n > 1 ? "s" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Animation" htmlFor="sub-anim">
                      <Select value={String(opts.animation ?? "default")} onValueChange={(v) => setOpt("animation", v === "default" ? undefined : v)} disabled={!canEdit}>
                        <SelectTrigger id="sub-anim">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="default">Style default</SelectItem>
                          {ANIMATIONS.map((a) => (
                            <SelectItem key={a.value} value={a.value}>
                              {a.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <Field label="Position" htmlFor="sub-pos">
                    <Select value={draft.subtitle_position} onValueChange={(v) => update({ subtitle_position: v })} disabled={!canEdit}>
                      <SelectTrigger id="sub-pos">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="bottom">Bottom</SelectItem>
                        <SelectItem value="middle">Middle</SelectItem>
                        <SelectItem value="top">Top</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <ToggleRow label="Emojis" hint="Adds an emoji after words like money, fire, funny" checked={!!opts.emoji} disabled={!canEdit} onChange={(v) => setOpt("emoji", v ? true : undefined)} />
                  <SliderRow label="Size" value={draft.subtitle_size} min={32} max={96} step={2} display={`${draft.subtitle_size}`} disabled={!canEdit} onChange={(v) => update({ subtitle_size: v })} />
                </>
              )}
              <ToggleRow label="Title card" hint="Shows the clip title for the first seconds" checked={draft.title_overlay} disabled={!canEdit} onChange={(v) => update({ title_overlay: v })} icon={<Type className="size-4" />} />
            </div>
          </InspectorSection>

          <div id="insp-hit" className="scroll-mt-16 space-y-4">
            {clip.viral && <ScoreCardM clip={clip} onClipChange={adopt} />}
            <ReviseBox clip={clip} onChanged={adopt} />
            <PolishPanelM clip={clip} onChanged={adopt} />
            <VariationsPanel clipId={clip.id} onOpenClip={(clipId) => router.push(`/editor/${clipId}`)} />
            <CoverMaker clip={clip} />
          </div>

          <div id="insp-extras" className="scroll-mt-16">
            <ExtrasPanelM clip={clip} onChanged={adopt} />
          </div>

          <InspectorSection id="export" index="05" title="Export" icon={<Film />}>
            <p className="mb-4 text-xs text-muted">
              {onDevice
                ? "Your own GPU and CPU cut, reframe and caption the clip, then the H.264 MP4 saves to your downloads. Nothing is uploaded."
                : "The server renders the trimmed, reframed and captioned clip as an H.264 MP4 you can download."}
            </p>
            {look === "card" && draft.subtitles_enabled && !onDevice && (
              <p className="mb-4 rounded-xl border border-warning/40 bg-warning/[0.08] p-3 text-xs text-foreground" role="note">
                This clip uses the Card caption look, which this app draws. The server renders it in the Viral style instead.{" "}
                {!asset.source_local && deviceOk ? "Choose “This device” under Render on to get Card." : "This browser can't render on the device, so the server's Viral style will be used."}
              </p>
            )}
            <div className="space-y-3.5">
              <Field label="Resolution" htmlFor="ex-preset" hint="1080p is Full HD, the sharpest. 720p renders faster and makes smaller files.">
                <Select value={presetId} onValueChange={setPresetId}>
                  <SelectTrigger id="ex-preset">
                    <SelectValue placeholder="Choose a preset" />
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                        {p.id === presets[0]?.id ? " · best quality" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {!asset.source_local && deviceOk && (
                <Field label="Render on" htmlFor="ex-where">
                  <Select value={renderOn} onValueChange={(v) => setRenderOn(v as "device" | "server")}>
                    <SelectTrigger id="ex-where">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="device">This device (GPU/CPU)</SelectItem>
                      <SelectItem value="server">The server</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
              <Button variant="primary" size="lg" className="w-full" loading={requestExport.isPending || liveRender} disabled={!presetId || saveState === "saving"} onClick={() => requestExport.mutate()}>
                {onDevice ? <Cpu /> : <Wand2 />} Render export
              </Button>
            </div>

            <div className="mt-6 border-t border-border pt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="label text-subtle">Exports of this clip</h3>
                {activeRender && <Loader2 className="size-4 animate-spin text-blue" />}
              </div>
              {exportsList.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-muted">No exports yet.</p>
              ) : (
                <ul className="space-y-2">
                  {exportsList.map((e) => (
                    <li key={e.id} className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="timecode truncate text-[12.5px] font-medium">{e.preset.replace(/_/g, " ")}</span>
                        {isStale(e) ? <Badge tone="warning">Interrupted</Badge> : <StatusBadge map={EXPORT_STATUS} value={e.status} />}
                      </div>
                      {e.local && e.status === "rendering" && !isStale(e) && <p className="text-xs text-muted">Rendering on this device. Progress is in the sidebar.</p>}
                      {!e.local && (e.status === "queued" || e.status === "rendering") && (
                        <div className="flex items-center gap-2">
                          <Progress value={e.progress} tone="blue" />
                          <span className="tabular w-9 text-right text-xs text-muted">{Math.round(e.progress * 100)}%</span>
                        </div>
                      )}
                      {e.error && <p className="text-xs text-danger">{e.error}</p>}
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>
                          {relativeTime(e.created_at)}
                          {e.size_bytes > 0 && ` · ${formatBytes(e.size_bytes)}`}
                        </span>
                        <span className="flex gap-1">
                          {isStale(e) && (
                            <Button variant="ghost" size="sm" onClick={() => removeExport.mutate(e.id)}>
                              <Trash2 /> Remove
                            </Button>
                          )}
                          {e.status === "ready" && e.local && <span className="py-1.5 text-xs text-muted">Saved on your device</span>}
                          {e.status === "ready" && !e.local && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => setPreviewExport(e)}>
                                <Play /> Preview
                              </Button>
                              <Button asChild variant="secondary" size="sm">
                                <a href={`/api/exports/${e.id}/download`} download>
                                  <Download /> Download
                                </a>
                              </Button>
                            </>
                          )}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </InspectorSection>

          <PostPackPanelM clip={clip} />

          <Panel className="p-5">
            <dl className="divide-y divide-border">
              <KeyValue label="Source">{asset.width}×{asset.height}</KeyValue>
              <KeyValue label="Clip range">{formatDuration(draft.start_s, true)} – {formatDuration(draft.end_s, true)}</KeyValue>
              <KeyValue label="Origin">{clip.origin === "suggested" ? `Suggested (score ${Math.round((clip.score ?? 0) * 100)})` : "Manual"}</KeyValue>
            </dl>
            {clip.reason && <p className="mt-2 text-xs text-muted">{clip.reason}</p>}
          </Panel>
        </aside>
      </div>

      <Dialog open={!!previewExport} onOpenChange={(o) => !o && setPreviewExport(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Rendered preview</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center p-5">
            {previewExport && <video src={`/api/exports/${previewExport.id}/stream`} controls autoPlay className="max-h-[65vh] rounded-lg bg-black" />}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ================================================================ Caption style specimens */
/** A two-word sample of each caption style, drawn the way it renders, so the picker shows rather than describes. */
function StyleSpecimen({ style, box }: { style: string; box: string }) {
  const base = "flex h-14 items-center justify-center bg-[radial-gradient(90%_80%_at_70%_0%,rgb(255_59_31/0.28),transparent_70%),#0d0d0d] px-1.5";
  const shadow = { textShadow: "0 1px 0 #000, 0 0 6px rgba(0,0,0,.7)" };
  if (style === "card")
    return (
      <span aria-hidden className={base}>
        <span className="text-[13px] uppercase leading-none text-white" style={{ fontFamily: CARD_FONT_FAMILY, fontWeight: 800, letterSpacing: "-0.035em" }}>
          Key{" "}
          <span className="rounded-[0.12em] px-[0.14em]" style={{ background: box, color: cardTextOn(box) }}>
            word
          </span>
        </span>
      </span>
    );
  const word = (text: string, color?: string, glow?: boolean) => (
    <span style={{ color, textShadow: glow && color ? `0 0 6px ${color}, 0 0 12px ${color}` : undefined }}>{text}</span>
  );
  const sample: Record<string, React.ReactNode> = {
    viral: (
      <>
        KEY {word("WORD", "#FFD60A")}
      </>
    ),
    neon: (
      <>
        KEY {word("WORD", "#39E639", true)}
      </>
    ),
    pop: (
      <>
        {word("KEY", "#FFD60A")} WORD
      </>
    ),
    bold: (
      <span className="text-[15px]">
        {word("KEY", "#FF5B2E")} WORD
      </span>
    ),
    classic: <span className="font-semibold normal-case">Key word</span>,
    boxed: (
      <>
        KEY{" "}
        <span className="rounded-[0.14em] px-[0.16em]" style={{ background: "#FFD60A", color: "#111" }}>
          WORD
        </span>
      </>
    ),
    karaoke: (
      <>
        {word("KEY", "#FFD60A")} <span className="opacity-60">WORD</span>
      </>
    ),
    minimal: <span className="text-[11px] font-medium normal-case tracking-wide">Key word</span>,
  };
  return (
    <span aria-hidden className={base}>
      <span className="text-[12.5px] font-black uppercase leading-none text-white" style={shadow}>
        {sample[style]}
      </span>
    </span>
  );
}

/* ================================================================ Inspector */
const SECTIONS = [
  ["frame", "Frame"],
  ["styles", "Styles"],
  ["captions", "Captions"],
  ["hit", "Make it hit"],
  ["extras", "Extras"],
  ["export", "Export"],
] as const;

/** Jump links for the inspector; the section in view is lit. Every section stays rendered, so nothing hides behind a tab. */
function InspectorRail({ onJump }: { onJump: (id: string) => void }) {
  const [current, setCurrent] = useState<string>("frame");
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const aside = ref.current?.parentElement;
    if (!aside) return;
    const scrolls = getComputedStyle(aside).overflowY === "auto";
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setCurrent(top.target.id.replace("insp-", ""));
      },
      // on a narrow screen the header and this strip cover the top of the page: what is behind them is not "in view"
      { root: scrolls ? aside : null, rootMargin: scrolls ? "0px 0px -65% 0px" : "-136px 0px -65% 0px" },
    );
    SECTIONS.forEach(([id]) => {
      const el = document.getElementById(`insp-${id}`);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return (
    <nav ref={ref} aria-label="Editor sections" className="sticky top-14 z-10 -mx-1 bg-background/95 px-1 py-1 xl:top-0">
      {/* Wraps rather than scrolls: a section cut off at the edge looks like it is not there. */}
      <div className="flex flex-wrap gap-0.5 rounded-[18px] border border-border bg-surface p-1">
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onJump(id)}
            aria-current={current === id ? "true" : undefined}
            className={cn("grow rounded-full px-2 py-1.5 text-[12.5px] transition-colors", current === id ? "bg-foreground text-background" : "text-muted hover:text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function InspectorSection({ id, index, title, icon, children }: { id: string; index: string; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Panel id={`insp-${id}`} className="scroll-mt-16 p-5">
      <h2 className="mb-4 flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em] [&_svg]:size-4 [&_svg]:text-accent">
        <span className="timecode text-[11px] font-normal text-subtle">{index}</span>
        {icon}
        {title}
      </h2>
      {children}
    </Panel>
  );
}

/* ================================================================ Stage (live reframe preview) */
function Stage({
  asset,
  src,
  onChooseFile,
  video,
  draft,
  aspect,
  view,
  cues,
  lines,
  look,
  lookBox,
  playhead,
  track,
  finds,
  onFocus,
  canEdit,
  onTime,
  onPlayState,
}: {
  asset: Asset;
  src: string | null;
  onChooseFile: () => void;
  video: React.RefObject<HTMLVideoElement | null>;
  draft: Draft;
  aspect: number;
  view: "reframed" | "source";
  cues: Cue[];
  lines: CaptionLine[];
  look: CaptionLook | null;
  lookBox: string;
  playhead: number;
  track: FocusTrack | null;
  /** People and things found in the current picture, drawn over the source view. */
  finds: FrameFinds | null;
  onFocus: (f: { focus_x: number; focus_y: number }) => void;
  canEdit: boolean;
  onTime: (t: number) => void;
  onPlayState: (p: boolean) => void;
}) {
  const [boxRef, boxW] = useWidth();
  const srcAspect = (asset.width ?? 16) / (asset.height ?? 9);
  // While following, the crop is wherever the camera path says it is at the playhead.
  const live = track ? focusAt(track, playhead) : { x: draft.focus_x, y: draft.focus_y };
  // stack and pip are drawn as crop when the source is not wide (like the renderers do) or its size is not known
  const srcW = asset.width ?? 1920;
  const srcH = asset.height ?? 1080;
  const mode = effectiveLayout(layoutOf(draft.reframe_mode), asset.width, asset.height);
  const panels = previewPanels(mode, 1080, Math.round(1080 / aspect), srcW, srcH);
  const closeUp = mode === "stack" || mode === "pip" ? panels.find((p) => p.kind === "focus") : undefined;
  const frac = cropFractions(srcW, srcH, closeUp ? closeUp.w / closeUp.h : aspect, live.x, live.y, draft.zoom);
  const line = draft.subtitles_enabled ? lineAt(lines, playhead) : undefined;
  const caption = draft.subtitles_enabled && !lines.length ? cues.find((s) => playhead >= s.start && playhead < s.end) : undefined;
  const showTitle = draft.title_overlay && playhead - draft.start_s < 3.5 && playhead >= draft.start_s;
  const fx = `${live.x * 100}%`;
  const fy = `${live.y * 100}%`;
  const dragging = useRef(false);

  // The browser reports the playback time only a few times a second, which would make the camera step. While following
  // and playing, read the video's clock on every screen refresh and move the picture directly. Paused, the loop stops and
  // the frame is placed once per seek, so an idle editor leaves the GPU free for on-device transcription and rendering.
  useEffect(() => {
    const el = video.current;
    if (!track || !el || view !== "reframed" || mode !== "crop") return; // in stack and pip the close-up canvas follows instead
    let raf = 0;
    const place = () => {
      const v = video.current;
      if (!v) return;
      const f = focusAt(track, v.currentTime);
      const pos = `${f.x * 100}% ${f.y * 100}%`;
      v.style.objectPosition = pos;
      v.style.transformOrigin = pos;
    };
    const tick = () => {
      place();
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      tick();
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      place();
    };
    if (el.paused) place();
    else start();
    el.addEventListener("play", start);
    el.addEventListener("pause", stop);
    el.addEventListener("seeked", place);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("play", start);
      el.removeEventListener("pause", stop);
      el.removeEventListener("seeked", place);
    };
  }, [track, view, video, mode]);

  const pointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canEdit || mode === "blur_fit") return;
    const r = e.currentTarget.getBoundingClientRect();
    onFocus(focusFromPointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, frac));
  };

  // One <video> element is shared across both views so playback never restarts when switching tabs.
  const reframed = view === "reframed";
  const containerStyle: React.CSSProperties = reframed
    ? { aspectRatio: String(aspect), height: "min(44vh, 540px)", maxWidth: "100%" }
    : { aspectRatio: String(srcAspect), width: "100%", maxHeight: "44vh" };
  const scale = boxW / 1080;

  return (
    <div className="flex justify-center bg-[radial-gradient(60%_80%_at_50%_0%,rgb(255_59_31/0.07),transparent_70%),radial-gradient(circle,rgb(255_255_255/0.05)_1px,transparent_1px)] bg-[length:auto,18px_18px] px-4 py-5">
      <div ref={boxRef} className="relative overflow-hidden rounded-[14px] bg-black shadow-[0_30px_80px_-24px_rgb(0_0_0/0.9),0_0_0_1px_rgb(255_255_255/0.06)]" style={containerStyle}>
        {!src && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-surface-2 p-4 text-center">
            <p className="text-xs text-muted">This video is on your computer. Select it again to preview and render.</p>
            <Button variant="primary" size="sm" onClick={onChooseFile}>
              Select the video file
            </Button>
          </div>
        )}
        {reframed && (mode === "blur_fit" || mode === "pip") && asset.has_thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/media/${asset.id}/thumbnail`} alt="" className="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-2xl" />
        )}
        <video
          ref={video}
          src={src ?? undefined}
          preload="auto"
          playsInline
          className="absolute inset-0 size-full"
          style={
            !reframed
              ? { objectFit: "contain" }
              : mode === "blur_fit" || mode === "pip"
                ? { objectFit: "contain" }
                : mode === "stack"
                  ? { objectFit: "contain", height: panels[0]!.h * scale }
                  : { objectFit: "cover", objectPosition: `${fx} ${fy}`, transform: `scale(${draft.zoom})`, transformOrigin: `${fx} ${fy}` }
          }
          onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)}
          onPlay={() => onPlayState(true)}
          onPause={() => onPlayState(false)}
          onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play() : e.currentTarget.pause())}
        />
        {reframed && closeUp && <LayoutCloseUp video={video} panel={closeUp} scale={scale} track={track} focusX={draft.focus_x} focusY={draft.focus_y} zoom={draft.zoom} />}
        {/* crop window overlay on source view */}
        {!reframed && mode !== "blur_fit" && (
          <div
            className={cn("absolute inset-0 touch-none", canEdit && "cursor-crosshair")}
            onPointerDown={(e) => ((dragging.current = true), e.currentTarget.setPointerCapture(e.pointerId), pointer(e))}
            onPointerMove={(e) => dragging.current && pointer(e)}
            onPointerUp={() => (dragging.current = false)}
            role="group"
            aria-label="Drag to position the crop window"
          >
            <div className="absolute inset-0 bg-black/60" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${frac.x * 100}% ${frac.y * 100}%,${frac.x * 100}% ${(frac.y + frac.h) * 100}%,${(frac.x + frac.w) * 100}% ${(frac.y + frac.h) * 100}%,${(frac.x + frac.w) * 100}% ${frac.y * 100}%,${frac.x * 100}% ${frac.y * 100}%)` }} />
            <div className="absolute rounded-sm border-2 border-white shadow-[0_0_0_1px_#000]" style={{ left: `${frac.x * 100}%`, top: `${frac.y * 100}%`, width: `${frac.w * 100}%`, height: `${frac.h * 100}%` }} />
          </div>
        )}
        {!reframed && finds && <DetectionBoxes finds={finds} aspect={srcAspect} />}
        {reframed && showTitle && (
          <div className="pointer-events-none absolute inset-x-0 top-[7%] flex justify-center px-[6%]">
            <span className="rounded-md bg-black/65 px-3 py-1.5 text-center font-bold leading-tight text-white" style={{ fontSize: Math.max(11, 60 * scale) }}>
              {draft.title}
            </span>
          </div>
        )}
        {reframed && (line || caption) && (
          <div
            className={cn("pointer-events-none absolute inset-x-0 flex justify-center px-[6%]", draft.subtitle_position === "top" ? "top-[12%]" : draft.subtitle_position === "middle" ? "top-1/2 -translate-y-1/2" : aspect <= 0.59 ? "bottom-[20%]" : "bottom-[9%]")}
          >
            {line ? (
              <CaptionPreview line={line} time={playhead} fontPx={Math.max(10, draft.subtitle_size * scale)} look={look} box={lookBox} style={draft.caption_style} />
            ) : (
              <span className="text-center font-bold leading-tight text-white [text-shadow:0_0_4px_#000,0_0_2px_#000,0_1px_6px_#000]" style={{ fontSize: Math.max(10, draft.subtitle_size * scale) }}>
                {caption?.text}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================ small controls */
function SaveIndicator({ state, canEdit, onRetry }: { state: string; canEdit: boolean; onRetry: () => void }) {
  if (!canEdit) return <Badge tone="neutral">Read-only</Badge>;
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted" role="status" aria-live="polite">
      {state === "saving" && (
        <>
          <Loader2 className="size-3.5 animate-spin" /> Saving…
        </>
      )}
      {state === "saved" && (
        <>
          <Check className="size-3.5 text-success" /> Saved
        </>
      )}
      {state === "error" && (
        <>
          <span className="text-danger">Not saved. Your edits are kept on this page: retry before you leave.</span>
          <button type="button" onClick={onRetry} className="rounded font-medium text-foreground underline underline-offset-2 outline-offset-2 hover:text-accent-strong">
            Retry
          </button>
        </>
      )}
      {state === "idle" && <span className="text-subtle">Changes save automatically</span>}
    </span>
  );
}

function SliderRow({ label, value, min, max, step, display, disabled, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[13px]">
        <span className="font-medium">{label}</span>
        <span className="tabular text-xs text-muted">{display}</span>
      </div>
      <Slider aria-label={label} value={[value]} min={min} max={max} step={step} disabled={disabled} onValueChange={([v]) => onChange(v!)} />
    </div>
  );
}

function ToggleRow({ label, hint, checked, disabled, onChange, icon }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; icon?: React.ReactNode }) {
  const id = useMemo(() => `t-${label.replace(/\W+/g, "-")}`, [label]);
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="flex items-center gap-2 text-[13px] font-medium">
          {icon}
          {label}
        </span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function TimeField({ label, value, min, max, disabled, onChange, onSet }: { label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (v: number) => void; onSet: () => void }) {
  const [text, setText] = useState(value.toFixed(2));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value.toFixed(2));
  }, [value, focused]);
  const commit = () => {
    const n = parseFloat(text);
    if (!isNaN(n)) onChange(Math.round(clamp(n, min, max) * 100) / 100);
    setFocused(false);
  };
  return (
    <div className="flex items-center gap-1">
      <Tooltip content={`Set ${label.toLowerCase()} point at the playhead`}>
        <Button variant="secondary" size="sm" disabled={disabled} onClick={onSet}>
          {label}
        </Button>
      </Tooltip>
      <Input
        aria-label={`${label} time in seconds`}
        value={text}
        disabled={disabled}
        inputMode="decimal"
        onFocus={() => setFocused(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.blur(), undefined)}
        className="tabular h-8 w-[4.25rem] px-1.5 text-center text-[13px]"
      />
    </div>
  );
}
