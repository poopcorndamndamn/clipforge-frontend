"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Captions, Check, Crop, Download, Eye, Film, Loader2, Pause, Play, Repeat, ShieldCheck, SkipBack, Type, Wand2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { DecisionPanel } from "@/components/app/media-bits";
import { ErrorState, KeyValue, PageSkeleton, Panel, PanelHeader, useCrumb } from "@/components/app/page-bits";
import { Timeline } from "@/components/app/timeline";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress, Slider, Switch, Tabs, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Tooltip } from "@/components/ui/menus";
import { api, ApiError } from "@/lib/api";
import { ASPECTS, EXPORT_STATUS, USE_CODES } from "@/lib/constants";
import { cropFractions, focusFromPointer } from "@/lib/reframe";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Asset, Clip, Country, Cue, Decision, Export, Preset, Scene } from "@/lib/types";
import { CaptionEditor } from "@/components/app/caption-editor";
import { cn, clamp, formatBytes, formatDuration, relativeTime } from "@/lib/utils";

type Draft = Pick<Clip, "title" | "start_s" | "end_s" | "aspect_ratio" | "reframe_mode" | "focus_x" | "focus_y" | "zoom" | "subtitles_enabled" | "subtitle_position" | "subtitle_size" | "title_overlay">;
const FIELDS: (keyof Draft)[] = ["title", "start_s", "end_s", "aspect_ratio", "reframe_mode", "focus_x", "focus_y", "zoom", "subtitles_enabled", "subtitle_position", "subtitle_size", "title_overlay"];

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
  const { wid, can } = useSession();
  const qc = useQueryClient();
  const clipQ = useWsQuery<Clip>(["clip", id], `/clips/${id}`);
  const clip = clipQ.data;
  const assetId = clip?.asset_id;
  const assetQ = useWsQuery<Asset>(["media", assetId], assetId ? `/media/${assetId}` : null);
  const scenesQ = useWsQuery<Scene[]>(["scenes", assetId], assetId && assetQ.data?.access_state === "active" ? `/media/${assetId}/scenes` : null);
  const [liveCues, setLiveCues] = useState<Cue[]>([]);
  const presetsQ = useWsQuery<Preset[]>(["presets"], "/export-presets", { staleTime: Infinity });
  const exportsQ = useWsQuery<Export[]>(["exports", "clip", id], `/exports?clip_id=${id}`, {
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "queued" || e.status === "rendering") ? 1200 : false),
  });
  const countries = useQuery({ queryKey: ["countries"], queryFn: () => api.get<Country[]>("/reference/countries"), staleTime: Infinity });
  useCrumb(clip?.title);

  const asset = assetQ.data;
  const suspended = !!asset && asset.access_state !== "active";
  const canEdit = can("clip:write") && !suspended;

  // ---- local draft with debounced autosave --------------------------------------------------
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const pending = useRef<Partial<Draft>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (clip && loadedFor.current !== clip.id) {
      loadedFor.current = clip.id;
      setDraft(Object.fromEntries(FIELDS.map((k) => [k, clip[k]])) as Draft);
    }
  }, [clip]);

  const flush = useCallback(async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    setSaveState("saving");
    try {
      const updated = await api.patch<Clip>(`/workspaces/${wid}/clips/${id}`, patch);
      // Keep the cached clip current: dependent queries (captions in range, live rights check) key off `updated_at`.
      qc.setQueryData(["ws", wid, "clip", id], updated);
      setSaveState("saved");
    } catch (e) {
      pending.current = { ...patch, ...pending.current };
      setSaveState("error");
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    }
  }, [wid, id, qc]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const update = useCallback(
    (patch: Partial<Draft>) => {
      if (!canEdit) return;
      setDraft((d) => (d ? { ...d, ...patch } : d));
      pending.current = { ...pending.current, ...patch };
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [canEdit, flush],
  );

  // ---- player ------------------------------------------------------------------------------------
  const video = useRef<HTMLVideoElement>(null);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [view, setView] = useState<"reframed" | "source">("reframed");
  const startRef = useRef(0);
  const endRef = useRef(0);
  const loopRef = useRef(true);
  // Event handlers (keyboard, timeupdate) read the latest values through refs, synced after each render.
  useEffect(() => {
    startRef.current = draft?.start_s ?? 0;
    endRef.current = draft?.end_s ?? 0;
    loopRef.current = loop;
  }, [draft?.start_s, draft?.end_s, loop]);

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
      const t = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable || t.getAttribute("role") === "slider") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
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
  const [use, setUse] = useState("social_short_form");
  const [territory, setTerritory] = useState("WORLDWIDE");
  const [presetId, setPresetId] = useState<string>("");
  const [blocked, setBlocked] = useState<Decision | null>(null);
  const [previewExport, setPreviewExport] = useState<Export | null>(null);

  const presets = useMemo(() => (presetsQ.data ?? []).filter((p) => p.aspect === draft?.aspect_ratio), [presetsQ.data, draft?.aspect_ratio]);
  useEffect(() => {
    if (presets.length && !presets.some((p) => p.id === presetId)) setPresetId(presets[presets.length > 1 ? 1 : 0]!.id);
  }, [presets, presetId]);

  const rights = useWsQuery<Decision>(["clip-rights", id, use, territory, clip?.updated_at], clip ? `/clips/${id}/rights?use=${use}&territory=${territory}` : null);
  const requestExport = useWsMutation<void, Export>(
    async (w) => {
      if (timer.current) clearTimeout(timer.current);
      await flush();
      return api.post(`/workspaces/${w}/exports`, { clip_id: id, preset: presetId, intended_use: use, target_territory: territory });
    },
    {
      success: "Render queued. You'll be able to review it once it finishes.",
      invalidate: [["exports"], ["jobs"], ["dashboard"]],
      onSuccess: () => setBlocked(null),
      silentError: true,
    },
  );
  useEffect(() => {
    const e = requestExport.error;
    if (e instanceof ApiError && e.code === "rights_blocked") setBlocked(e.details as Decision);
    else if (e) toast.error(e.message);
  }, [requestExport.error]);
  useEffect(() => setBlocked(null), [use, territory, draft?.start_s, draft?.end_s, presetId]);

  if (clipQ.error) return <ErrorState error={clipQ.error} onRetry={clipQ.refetch} title="Clip unavailable" />;
  if (!clip || !draft || !asset) return <PageSkeleton />;
  const duration = asset.duration_s ?? 1;
  const clipLen = draft.end_s - draft.start_s;
  const aspect = ASPECTS.find((a) => a.value === draft.aspect_ratio)!;
  const sceneRanges = (scenesQ.data ?? []).map((s) => ({ start: s.start_s, end: s.end_s }));
  const exportsList = exportsQ.data ?? [];
  const activeRender = exportsList.some((e) => e.status === "queued" || e.status === "rendering");

  return (
    <div className="-mt-2">
      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="clip-title" className="sr-only">
            Clip title
          </label>
          <input
            id="clip-title"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            disabled={!canEdit}
            maxLength={200}
            className="w-full truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold tracking-tight hover:border-border focus:border-accent focus:outline-none disabled:opacity-100"
          />
          <p className="px-2 text-xs text-muted">
            from{" "}
            <Link href={`/media/${asset.id}`} className="underline-offset-2 hover:text-foreground hover:underline">
              {asset.title}
            </Link>{" "}
            · rights record <span className="font-mono">{clip.licence_reference}</span>
          </p>
        </div>
        <SaveIndicator state={saveState} canEdit={canEdit} />
      </div>

      {suspended && (
        <div role="alert" className="mb-4 flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/[0.07] p-3.5 text-[13.5px]">
          <ShieldCheck className="size-5 shrink-0 text-danger" />
          <span>
            The source asset is <b>{asset.access_state}</b>. This clip is read-only and can&apos;t be previewed or exported. {asset.access_state_reason}
          </span>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {/* stage */}
          <Panel className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <Tabs value={view} onValueChange={(v) => setView(v as "reframed" | "source")}>
                <TabsList className="border-0">
                  <TabsTrigger value="reframed" className="h-8 rounded-md border-0 px-3 data-[state=active]:bg-surface-3">
                    <Eye className="size-4" /> Reframed {draft.aspect_ratio}
                  </TabsTrigger>
                  <TabsTrigger value="source" className="h-8 rounded-md border-0 px-3 data-[state=active]:bg-surface-3">
                    <Crop className="size-4" /> Source frame
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <span className="hidden text-xs text-subtle sm:block">Preview approximates the final render</span>
            </div>
            {suspended ? (
              <div className="checker grid h-72 place-items-center rounded-xl text-sm text-muted">Preview disabled</div>
            ) : (
              <Stage
                wid={wid}
                asset={asset}
                video={video}
                draft={draft}
                aspect={aspect.ratio}
                view={view}
                cues={liveCues}
                playhead={playhead}
                onFocus={(f) => update(f)}
                canEdit={canEdit}
                onTime={(t) => {
                  setPlayhead(t);
                  const v = video.current;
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
            )}
            {/* transport */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Tooltip content="Play / pause (Space)">
                <Button variant="primary" size="icon" onClick={toggle} aria-label={playing ? "Pause" : "Play"} disabled={suspended}>
                  {playing ? <Pause /> : <Play />}
                </Button>
              </Tooltip>
              <Tooltip content="Back to clip start">
                <Button variant="secondary" size="icon" onClick={() => seek(draft.start_s)} aria-label="Go to clip start" disabled={suspended}>
                  <SkipBack />
                </Button>
              </Tooltip>
              <Tooltip content="Loop the clip range (L)">
                <Button variant={loop ? "secondary" : "ghost"} size="icon" onClick={() => setLoop((l) => !l)} aria-pressed={loop} aria-label="Loop clip">
                  <Repeat className={loop ? "text-accent-strong" : ""} />
                </Button>
              </Tooltip>
              <span className="tabular ml-1 text-[13px]">
                {formatDuration(playhead, true)} <span className="text-subtle">/ {formatDuration(duration)}</span>
              </span>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <TimeField label="In" value={draft.start_s} min={0} max={draft.end_s - 1} disabled={!canEdit} onChange={(v) => update({ start_s: v })} onSet={() => update({ start_s: clamp(playhead, 0, draft.end_s - 1) })} />
                <TimeField label="Out" value={draft.end_s} min={draft.start_s + 1} max={duration} disabled={!canEdit} onChange={(v) => update({ end_s: v })} onSet={() => update({ end_s: clamp(playhead, draft.start_s + 1, duration) })} />
                <Badge tone="accent" className="tabular">
                  {clipLen.toFixed(1)}s
                </Badge>
              </div>
            </div>
          </Panel>

          <Panel className="p-4">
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
            <p className="mt-3 text-xs text-subtle">
              Drag the handles to trim, drag the highlighted range to slide it, click to scrub. Shortcuts: <b>Space</b> play · <b>I</b>/<b>O</b> set in/out at playhead · <b>←/→</b> step (Shift = 1s) · <b>L</b> loop.
            </p>
          </Panel>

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

        {/* inspector */}
        <aside className="space-y-4">
          <Panel className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Crop className="size-4 text-accent-strong" /> Frame &amp; reframe
            </h2>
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
                      className={cn("flex flex-col items-center gap-1.5 rounded-lg border px-1 py-2.5 text-xs transition-colors disabled:opacity-50", draft.aspect_ratio === a.value ? "border-accent bg-accent/10 text-foreground" : "border-border text-muted hover:border-border-strong hover:text-foreground")}
                    >
                      <span className="block rounded-[3px] border-2 border-current" style={{ width: a.ratio >= 1 ? 22 : 22 * a.ratio, height: a.ratio >= 1 ? 22 / a.ratio : 22 }} />
                      <span className="font-medium">{a.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 text-[13px] font-medium">Reframe mode</div>
                <Tabs value={draft.reframe_mode} onValueChange={(v) => update({ reframe_mode: v as "crop" | "blur_fit" })}>
                  <TabsList className="rounded-lg border border-border bg-surface-2 p-1">
                    <TabsTrigger value="crop" disabled={!canEdit} className="h-7 flex-1 rounded-md border-0 text-[13px] data-[state=active]:bg-surface-3">
                      Crop to fill
                    </TabsTrigger>
                    <TabsTrigger value="blur_fit" disabled={!canEdit} className="h-7 flex-1 rounded-md border-0 text-[13px] data-[state=active]:bg-surface-3">
                      Fit + blur
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              {draft.reframe_mode === "crop" && (
                <div className="space-y-4">
                  <SliderRow label="Horizontal focus" value={draft.focus_x} min={0} max={1} step={0.01} display={`${Math.round(draft.focus_x * 100)}%`} disabled={!canEdit} onChange={(v) => update({ focus_x: v })} />
                  <SliderRow label="Vertical focus" value={draft.focus_y} min={0} max={1} step={0.01} display={`${Math.round(draft.focus_y * 100)}%`} disabled={!canEdit} onChange={(v) => update({ focus_y: v })} />
                  <SliderRow label="Zoom" value={draft.zoom} min={1} max={3} step={0.05} display={`${draft.zoom.toFixed(2)}×`} disabled={!canEdit} onChange={(v) => update({ zoom: v })} />
                  <p className="text-xs text-subtle">Tip: switch to “Source frame” and drag the rectangle to position the crop.</p>
                </div>
              )}
            </div>
          </Panel>

          <Panel className="p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Captions className="size-4 text-accent-strong" /> Subtitles &amp; title
            </h2>
            <div className="space-y-4">
              <ToggleRow label="Burn in subtitles" hint="Uses the transcript lines in range" checked={draft.subtitles_enabled} disabled={!canEdit} onChange={(v) => update({ subtitles_enabled: v })} />
              {draft.subtitles_enabled && (
                <>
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
                  <SliderRow label="Size" value={draft.subtitle_size} min={32} max={96} step={2} display={`${draft.subtitle_size}`} disabled={!canEdit} onChange={(v) => update({ subtitle_size: v })} />
                </>
              )}
              <ToggleRow label="Title card" hint="Shows the clip title for the first seconds" checked={draft.title_overlay} disabled={!canEdit} onChange={(v) => update({ title_overlay: v })} icon={<Type className="size-4" />} />
            </div>
          </Panel>

          {/* export */}
          <Panel className="p-5">
            <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
              <Film className="size-4 text-accent-strong" /> Export
            </h2>
            <p className="mb-4 text-xs text-muted">Rights are checked before rendering, after rendering, at approval and on every download.</p>
            <div className="space-y-3.5">
              <Field label="Preset" htmlFor="ex-preset">
                <Select value={presetId} onValueChange={setPresetId}>
                  <SelectTrigger id="ex-preset">
                    <SelectValue placeholder="Choose a preset" />
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Intended use" htmlFor="ex-use">
                <Select value={use} onValueChange={setUse}>
                  <SelectTrigger id="ex-use">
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
              <Field label="Target territory" htmlFor="ex-terr">
                <Select value={territory} onValueChange={setTerritory}>
                  <SelectTrigger id="ex-terr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WORLDWIDE">Worldwide</SelectItem>
                    {countries.data?.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <DecisionPanel decision={blocked ?? rights.data} />
              {can("export:request") ? (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={requestExport.isPending}
                  disabled={suspended || !presetId || saveState === "saving" || (rights.data ? !rights.data.allowed : false)}
                  onClick={() => requestExport.mutate()}
                >
                  <Wand2 /> Render export
                </Button>
              ) : (
                <p className="text-xs text-muted">Your role can&apos;t request exports.</p>
              )}
              {rights.data && !rights.data.allowed && <p className="text-xs text-muted">Fix the issues above (shorten the clip, change use or territory) or ask a rights manager to update the licence.</p>}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Exports of this clip" actions={activeRender ? <Loader2 className="size-4 animate-spin text-blue" /> : undefined} />
            {exportsList.length === 0 ? (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No exports yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {exportsList.map((e) => (
                  <li key={e.id} className="space-y-2 px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">{e.preset.replace(/_/g, " ")}</span>
                      <StatusBadge map={EXPORT_STATUS} value={e.status} />
                    </div>
                    {(e.status === "queued" || e.status === "rendering") && (
                      <div className="flex items-center gap-2">
                        <Progress value={e.progress} tone="blue" />
                        <span className="tabular w-9 text-right text-xs text-muted">{Math.round(e.progress * 100)}%</span>
                      </div>
                    )}
                    {e.error && <p className="text-xs text-danger">{e.error}</p>}
                    {e.invalidated_reason && <p className="text-xs text-danger">{e.invalidated_reason}</p>}
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>
                        {relativeTime(e.created_at)}
                        {e.size_bytes > 0 && ` · ${formatBytes(e.size_bytes)}`}
                      </span>
                      <span className="flex gap-1">
                        {(e.status === "pending_approval" || e.status === "approved") && (
                          <Button variant="ghost" size="sm" onClick={() => setPreviewExport(e)}>
                            <Play /> Preview
                          </Button>
                        )}
                        {e.status === "approved" && can("export:download") && (
                          <Button asChild variant="secondary" size="sm">
                            <a href={`/api/workspaces/${wid}/exports/${e.id}/download`}>
                              <Download /> Download
                            </a>
                          </Button>
                        )}
                        {e.status === "pending_approval" && (
                          <Button asChild variant="secondary" size="sm">
                            <Link href={`/distribution?export=${e.id}`}>Review</Link>
                          </Button>
                        )}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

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
            {previewExport && (
              <video src={`/api/workspaces/${wid}/exports/${previewExport.id}/stream`} controls autoPlay className="max-h-[65vh] rounded-lg bg-black" />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ================================================================ Stage (live reframe preview) */
function Stage({
  wid,
  asset,
  video,
  draft,
  aspect,
  view,
  cues,
  playhead,
  onFocus,
  canEdit,
  onTime,
  onPlayState,
}: {
  wid: string;
  asset: Asset;
  video: React.RefObject<HTMLVideoElement | null>;
  draft: Draft;
  aspect: number;
  view: "reframed" | "source";
  cues: Cue[];
  playhead: number;
  onFocus: (f: { focus_x: number; focus_y: number }) => void;
  canEdit: boolean;
  onTime: (t: number) => void;
  onPlayState: (p: boolean) => void;
}) {
  const [boxRef, boxW] = useWidth();
  const src = `/api/workspaces/${wid}/media/${asset.id}/stream`;
  const srcAspect = (asset.width ?? 16) / (asset.height ?? 9);
  const frac = cropFractions(asset.width ?? 1920, asset.height ?? 1080, aspect, draft.focus_x, draft.focus_y, draft.zoom);
  const caption = draft.subtitles_enabled ? cues.find((s) => playhead >= s.start && playhead < s.end) : undefined;
  const showTitle = draft.title_overlay && playhead - draft.start_s < 3.5 && playhead >= draft.start_s;
  const fx = `${draft.focus_x * 100}%`;
  const fy = `${draft.focus_y * 100}%`;
  const dragging = useRef(false);

  const pointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canEdit || draft.reframe_mode !== "crop") return;
    const r = e.currentTarget.getBoundingClientRect();
    onFocus(focusFromPointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, frac));
  };

  // One <video> element is shared across both views so playback never restarts when switching tabs.
  const reframed = view === "reframed";
  const containerStyle: React.CSSProperties = reframed
    ? { aspectRatio: String(aspect), height: "min(58vh, 560px)", maxWidth: "100%" }
    : { aspectRatio: String(srcAspect), width: "100%", maxHeight: "58vh" };
  const scale = boxW / 1080;

  return (
    <div className="flex justify-center rounded-xl bg-[radial-gradient(circle_at_50%_0%,#1a1d2b,#0b0c12)] p-3">
      <div ref={boxRef} className="relative overflow-hidden rounded-lg bg-black shadow-pop" style={containerStyle}>
        {reframed && draft.reframe_mode === "blur_fit" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/workspaces/${wid}/media/${asset.id}/thumbnail`} alt="" className="absolute inset-0 size-full scale-125 object-cover opacity-70 blur-2xl" />
        )}
        <video
          ref={video}
          src={src}
          preload="auto"
          playsInline
          className="absolute inset-0 size-full"
          style={
            !reframed
              ? { objectFit: "contain" }
              : draft.reframe_mode === "blur_fit"
                ? { objectFit: "contain" }
                : { objectFit: "cover", objectPosition: `${fx} ${fy}`, transform: `scale(${draft.zoom})`, transformOrigin: `${fx} ${fy}` }
          }
          onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)}
          onPlay={() => onPlayState(true)}
          onPause={() => onPlayState(false)}
          onClick={(e) => (e.currentTarget.paused ? void e.currentTarget.play() : e.currentTarget.pause())}
        />
        {/* crop window overlay on source view */}
        {!reframed && draft.reframe_mode === "crop" && (
          <div
            className={cn("absolute inset-0 touch-none", canEdit && "cursor-crosshair")}
            onPointerDown={(e) => ((dragging.current = true), e.currentTarget.setPointerCapture(e.pointerId), pointer(e))}
            onPointerMove={(e) => dragging.current && pointer(e)}
            onPointerUp={() => (dragging.current = false)}
            aria-label="Drag to position the crop window"
          >
            <div className="absolute inset-0 bg-black/60" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${frac.x * 100}% ${frac.y * 100}%,${frac.x * 100}% ${(frac.y + frac.h) * 100}%,${(frac.x + frac.w) * 100}% ${(frac.y + frac.h) * 100}%,${(frac.x + frac.w) * 100}% ${frac.y * 100}%,${frac.x * 100}% ${frac.y * 100}%)` }} />
            <div className="absolute rounded-sm border-2 border-accent shadow-[0_0_0_1px_#000]" style={{ left: `${frac.x * 100}%`, top: `${frac.y * 100}%`, width: `${frac.w * 100}%`, height: `${frac.h * 100}%` }} />
          </div>
        )}
        {reframed && showTitle && (
          <div className="pointer-events-none absolute inset-x-0 top-[7%] flex justify-center px-[6%]">
            <span className="rounded-md bg-black/65 px-3 py-1.5 text-center font-bold leading-tight text-white" style={{ fontSize: Math.max(11, 60 * scale) }}>
              {draft.title}
            </span>
          </div>
        )}
        {reframed && caption && (
          <div
            className={cn("pointer-events-none absolute inset-x-0 flex justify-center px-[6%]", draft.subtitle_position === "top" ? "top-[12%]" : draft.subtitle_position === "middle" ? "top-1/2 -translate-y-1/2" : "bottom-[9%]")}
          >
            <span className="text-center font-bold leading-tight text-white [text-shadow:0_0_4px_#000,0_0_2px_#000,0_1px_6px_#000]" style={{ fontSize: Math.max(10, draft.subtitle_size * scale) }}>
              {caption.text}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================ small controls */
function SaveIndicator({ state, canEdit }: { state: string; canEdit: boolean }) {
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
      {state === "error" && <span className="text-danger">Not saved</span>}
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
        className="tabular h-8 w-20 px-2 text-center text-[13px]"
      />
    </div>
  );
}
