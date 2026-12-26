"use client";

import { Download, FileVideo, ImageIcon, RotateCw, ScanFace } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ErrorState, Panel } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { Skeleton, Tabs, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/form";
import { errorMessage } from "@/lib/api";
import {
  COVER_ASPECTS,
  COVER_FONT_FAMILY,
  COVER_LOOKS,
  type CoverAspect,
  type CoverLook,
  type CoverLogo,
  DEFAULT_ACCENT,
  HOOK_MAX,
  type ScannedFrame,
  TEXT_POSITIONS,
  type TextPos,
  aspectInfo,
  bestCandidate,
  candidateTimes,
  coverCrop,
  coverFileName,
  defaultHook,
  drawCover,
  mainFace,
  normalizeHex,
  scanFrames,
  seekTo,
  whenLoaded,
} from "@/lib/cover";
import { type FocusTrack, focusAt } from "@/lib/framing";
import { type FrameDetector, bootFrameDetector } from "@/lib/local/faces";
import type { FaceRow } from "@/lib/local/objects";
import { useVideoSource } from "@/lib/local/use-video-source";
import { useApiQuery } from "@/lib/session";
import type { Asset, Clip } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

const FRAME_COUNT = 12;
const PREVIEW_LONG_SIDE = 560;
const FINDER_BOOT_MS = 20_000;

type Stage = "idle" | "loading" | "scanning" | "ready" | "error";

/**
 * Makes a cover image for a clip: picks a sharp frame with a face on it, lets you choose another, puts a hook line on it and
 * saves a JPG. All of it happens in this browser tab: the frame is read from the video on this device (or the server's preview
 * stream for uploaded videos), the face finder is the editor's own on-device one, and the picture is never uploaded.
 */
export function CoverMaker({ clip }: { clip: Clip }) {
  const assetQ = useApiQuery<Asset>(["media", clip.asset_id], `/media/${clip.asset_id}`);
  const source = useVideoSource(assetQ.data);
  const [fileNote, setFileNote] = useState<string | null>(null);

  const head = (
    <>
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <ImageIcon className="size-4 text-accent-strong" aria-hidden /> Make a cover
      </h2>
      <p className="mb-4 text-xs text-muted">Pick a frame, put your hook on it, save a JPG. Made on this device: the picture is never uploaded.</p>
    </>
  );

  if (assetQ.isPending) {
    return (
      <Panel className="p-5">
        {head}
        <div role="status" aria-label="Loading the video details">
          <Skeleton className="h-9 w-full" />
        </div>
      </Panel>
    );
  }
  if (assetQ.isError) {
    return (
      <Panel className="p-5">
        {head}
        <ErrorState error={assetQ.error} title="Could not load the video" onRetry={() => void assetQ.refetch()} className="py-8" />
      </Panel>
    );
  }
  if (source.needsFile || !source.previewUrl) {
    return (
      <Panel className="p-5">
        {head}
        <div className="rounded-lg border border-dashed border-border-strong/70 p-4 text-[13px]">
          <p className="font-medium">This video lives only on your device</p>
          <p className="mt-1 text-xs text-muted">Choose the same file again and a cover can be made from it. It is read here and goes nowhere.</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={async () => {
              const r = await source.chooseFile();
              setFileNote(r.ok ? null : (r.message ?? "No file chosen."));
            }}
          >
            <FileVideo /> Choose the video file
          </Button>
          {fileNote && (
            <p role="alert" className="mt-2 text-xs text-danger">
              {fileNote}
            </p>
          )}
        </div>
      </Panel>
    );
  }
  return (
    <Panel className="p-5">
      {head}
      <CoverStudio clip={clip} previewUrl={source.previewUrl} />
    </Panel>
  );
}

function CoverStudio({ clip, previewUrl }: { clip: Clip; previewUrl: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detectorRef = useRef<FrameDetector | null>(null);

  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(0); // 0 until the user asks; each ask (or "Look again") starts a new scan
  const [frames, setFrames] = useState<ScannedFrame[]>([]);
  const [finderRan, setFinderRan] = useState(false);
  const [bestAt, setBestAt] = useState<number | null>(null);
  const [time, setTime] = useState(clip.start_s);
  const [faces, setFaces] = useState<readonly FaceRow[]>([]);
  const [tick, setTick] = useState(0); // bumps when the video shows a new picture
  const [seeking, setSeeking] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [aspect, setAspect] = useState<CoverAspect>(() => COVER_ASPECTS.find((a) => a.value === clip.aspect_ratio)?.value ?? "9:16");
  const [look, setLook] = useState<CoverLook>("bold");
  const [pos, setPos] = useState<TextPos>("bottom");
  const [hookEdit, setHookEdit] = useState<string | null>(null);
  const [accentEdit, setAccentEdit] = useState<string | null>(null);

  const pack = useApiQuery<{ hooks: string[] }>(["post-pack", clip.id, clip.title], `/clips/${clip.id}/post-pack`);
  const brand = useApiQuery<{ accent: string | null; has_logo: boolean; logo_corner: CoverLogo["corner"]; logo_size: number }>(["brand"], "/brand");
  const [includeLogo, setIncludeLogo] = useState(false);
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement | null } | null>(null);
  const logoUrl = includeLogo && brand.data?.has_logo ? `/api/brand/logo?v=${brand.dataUpdatedAt}` : null;
  useEffect(() => {
    if (!logoUrl) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    const finish = (value: HTMLImageElement | null) => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      setLoaded({ url: logoUrl, image: value });
    };
    const timer = setTimeout(() => finish(null), 10000);
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = logoUrl;
    return () => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
    };
  }, [logoUrl]);
  const loadingLogo = !!logoUrl && loaded?.url !== logoUrl;
  const logo = useMemo<CoverLogo | undefined>(() => {
    if (!brand.data || loaded?.url !== logoUrl || !loaded?.image) return undefined;
    return { image: loaded.image, corner: brand.data.logo_corner, size: brand.data.logo_size };
  }, [brand.data, loaded, logoUrl]);
  const suggestions = useMemo(() => (pack.data?.hooks ?? []).filter((h) => h.trim()).slice(0, 3), [pack.data]);
  const hook = hookEdit ?? defaultHook(pack.data?.hooks, clip.title);
  const accent = normalizeHex(accentEdit ?? brand.data?.accent, DEFAULT_ACCENT);

  // The face finder is started only after the user asks for a cover, and freed when the panel goes away.
  useEffect(
    () => () => {
      detectorRef.current?.dispose();
      detectorRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) {
      setFontsReady(true);
      return;
    }
    let live = true;
    void Promise.all([document.fonts.load(`800 64px ${COVER_FONT_FAMILY}`), document.fonts.load(`600 64px ${COVER_FONT_FAMILY}`)])
      .catch(() => undefined) // missing font: the fallbacks in the family draw instead
      .then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  // ---- scan: load the video, start the face finder, look at evenly spaced frames, pick the best -------------------------
  useEffect(() => {
    if (run === 0) return;
    const video = videoRef.current;
    if (!video) return;
    const ctl = new AbortController();
    void (async () => {
      try {
        setError(null);
        setStage("loading");
        await whenLoaded(video, ctl.signal);
        setStage("scanning");
        setProgress({ done: 0, total: FRAME_COUNT });
        if (!detectorRef.current) {
          const boot = bootFrameDetector().then(
            (d) => {
              if (ctl.signal.aborted) {
                d.dispose();
                return null;
              }
              return d;
            },
            (e: unknown) => {
              console.warn("Face finder unavailable for covers:", e);
              return null;
            },
          );
          const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), FINDER_BOOT_MS));
          const d = await Promise.race([boot, late]);
          if (d) detectorRef.current = d;
          else void boot.then((x) => x?.dispose()); // too slow: free it if it arrives later
        }
        const detector = detectorRef.current;
        const times = candidateTimes(clip.start_s, clip.end_s, FRAME_COUNT);
        const out = await scanFrames(video, times, {
          findFaces: detector ? async (v) => (await detector.look(v)).faces : undefined,
          signal: ctl.signal,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        if (ctl.signal.aborted) return;
        const best = bestCandidate(out.frames, out.faceFinderRan);
        setFrames(out.frames);
        setFinderRan(out.faceFinderRan);
        setBestAt(best);
        setTime(out.frames[Math.max(0, best)]?.t ?? clip.start_s);
        setStage("ready");
      } catch (e) {
        if (ctl.signal.aborted) return;
        setError(errorMessage(e));
        setStage("error");
      }
    })();
    return () => ctl.abort();
  }, [run, previewUrl, clip.start_s, clip.end_s]);

  // ---- show the chosen moment: seek (after a short pause while scrubbing), then find the faces in that exact picture --------
  useEffect(() => {
    if (stage !== "ready") return;
    const video = videoRef.current;
    if (!video) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        setSeeking(true);
        try {
          await seekTo(video, time, ctl.signal);
          const scanned = frames.find((f) => Math.abs(f.t - time) < 0.01);
          let found: readonly FaceRow[] = scanned?.faces ?? [];
          if (!scanned && detectorRef.current) found = (await detectorRef.current.look(video)).faces;
          if (ctl.signal.aborted) return;
          setFaces(found);
          setExportError(null);
          setTick((n) => n + 1);
          setSeeking(false);
        } catch (e) {
          if (ctl.signal.aborted) return;
          console.warn("Could not show that frame:", e);
          setExportError(errorMessage(e));
          setSeeking(false);
        }
      })();
    }, 90);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [stage, time, frames]);

  // ---- the crop for the chosen shape --------------------------------------------------------------------------------
  const cropFor = useCallback(
    (video: HTMLVideoElement, ratio: number) => {
      const track = clip.reframe_mode === "crop" && clip.framing?.mode === "follow" && (clip.framing.track?.length ?? 0) >= 2 ? (clip.framing.track as unknown as FocusTrack) : null;
      const focus = track ? focusAt(track, time) : { x: clip.focus_x, y: clip.focus_y };
      return coverCrop(video.videoWidth, video.videoHeight, ratio, { face: mainFace(faces), focusX: focus.x, focusY: focus.y, zoom: clip.reframe_mode === "crop" ? clip.zoom : 1 });
    },
    [clip.reframe_mode, clip.framing, clip.focus_x, clip.focus_y, clip.zoom, faces, time],
  );

  const info = aspectInfo(aspect);
  const previewSize = useMemo(() => {
    const k = PREVIEW_LONG_SIDE / Math.max(info.width, info.height);
    return { w: Math.round(info.width * k), h: Math.round(info.height * k) };
  }, [info]);

  // ---- paint the preview whenever anything it shows changes -----------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (stage !== "ready" || !canvas || !video || !video.videoWidth || !fontsReady) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawCover(ctx, video, { outW: previewSize.w, outH: previewSize.h, crop: cropFor(video, info.ratio), look, aspect, pos, hook, accent, logo, fontFamily: COVER_FONT_FAMILY });
  }, [stage, tick, fontsReady, previewSize, cropFor, info.ratio, look, aspect, pos, hook, accent, logo]);

  const start = () => {
    setStage("loading"); // mounts the video in this same render, so the scan can find it
    setRun((n) => n + 1);
  };
  const cancel = () => {
    setRun(0); // stops the scan: the effect above ends it when `run` changes
    setStage("idle");
  };

  const save = async () => {
    const video = videoRef.current;
    if (!video) return;
    setExporting(true);
    setExportError(null);
    try {
      await seekTo(video, time);
      const canvas = document.createElement("canvas");
      canvas.width = info.width;
      canvas.height = info.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser cannot draw pictures, so the cover cannot be saved.");
      drawCover(ctx, video, { outW: info.width, outH: info.height, crop: cropFor(video, info.ratio), look, aspect, pos, hook, accent, logo, fontFamily: COVER_FONT_FAMILY });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) throw new Error("The browser could not make the image.");
      const name = coverFileName(clip.title, aspect);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(`Saved ${name}`);
    } catch (e) {
      setExportError(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const hidden =
    stage === "idle" ? null : (
      // The picture source: played by nobody, so it sits off screen at one pixel. Seeking and drawing from it works the same.
      // It mounts only once a cover is asked for, so the editor does not buffer the video a second time for nothing.
      <video ref={videoRef} src={previewUrl} muted playsInline preload="auto" aria-hidden tabIndex={-1} className="pointer-events-none fixed left-0 top-0 size-px opacity-0" />
    );

  let body: ReactNode = null;
  if (stage === "idle") {
    body = (
      <div>
        <Button variant="primary" size="sm" onClick={start}>
          <ScanFace /> Find the best frame
        </Button>
        <p className="mt-2 text-xs text-subtle">Looks at {FRAME_COUNT} moments of this clip for a sharp one with a face on it. The first time, it loads a small face finder.</p>
      </div>
    );
  } else if (stage === "loading" || stage === "scanning") {
    const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0;
    body = (
      <div role="status" aria-live="polite">
        <p className="text-[13px] font-medium">{stage === "loading" ? "Opening the video…" : progress && progress.done > 0 ? `Looking at frame ${progress.done} of ${progress.total}…` : "Starting the face finder…"}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${stage === "loading" ? 4 : Math.max(6, pct)}%` }} />
        </div>
        <Button variant="ghost" size="sm" className="mt-3" onClick={cancel}>
          Cancel
        </Button>
      </div>
    );
  } else if (stage === "error") {
    body = (
      <div role="alert" className="rounded-lg border border-danger/25 bg-danger/5 p-3 text-[13px]">
        <p className="font-medium">Could not read frames from this video</p>
        <p className="mt-0.5 text-xs text-muted">{error}</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={start}>
          <RotateCw /> Try again
        </Button>
      </div>
    );
  }

  const pickedNote = finderRan
    ? bestAt != null && frames[bestAt] && frames[bestAt]!.faces.length > 0
      ? "Best guess: a sharp frame with a face. Pick another if you like."
      : "No clear face in any frame, so the sharpest frame is the best guess."
    : "The face finder could not start, so the best guess is the sharpest frame.";

  const ready = stage === "ready";
  const readyView = !ready ? null : (
    <>
      <div>
        <div className="grid place-items-center rounded-xl border border-border bg-surface-2/60 p-3">
          <div className="relative">
            <canvas
              ref={canvasRef}
              width={previewSize.w}
              height={previewSize.h}
              role="img"
              aria-label={`Cover preview, ${aspect}, frame at ${formatDuration(time, true)}. Hook: ${hook || "none"}`}
              className={cn("h-auto w-auto max-h-[420px] max-w-full rounded-md bg-black transition-opacity", seeking && "opacity-70")}
            />
            {seeking && <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">Loading frame…</span>}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted" aria-live="polite">
          {pickedNote}
        </p>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Label htmlFor="cover-frame">Frame</Label>
          <span className="timecode text-xs text-muted" aria-live="off">
            {formatDuration(time, true)}
          </span>
        </div>
        <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2" aria-label="Frames to choose from">
          {frames.map((f, i) => {
            const on = Math.abs(f.t - time) < 0.01;
            return (
              <li key={f.t} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Frame at ${formatDuration(f.t, true)}${i === bestAt ? ", best guess" : ""}${f.faces.length ? ", has a face" : ""}`}
                  onClick={() => setTime(f.t)}
                  className={cn("relative block overflow-hidden rounded-md border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50", on ? "border-accent" : "border-transparent hover:border-border-strong")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.thumb} alt="" className="block h-14 w-auto" />
                  {i === bestAt && <span className="absolute inset-x-0 bottom-0 bg-black/75 py-px text-center text-[10px] font-medium text-white">Best</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <input
          id="cover-frame"
          type="range"
          min={clip.start_s}
          max={Math.max(clip.end_s, clip.start_s + 0.1)}
          step={0.1}
          value={time}
          onChange={(e) => setTime(Number(e.target.value))}
          aria-valuetext={`${formatDuration(time, true)} into the video`}
          className="h-2 w-full cursor-pointer accent-[var(--accent)]"
        />
      </div>

      <div>
        <Label htmlFor="cover-hook">Hook line</Label>
        <div className="mt-1.5 flex gap-2">
          <Input id="cover-hook" value={hook} maxLength={HOOK_MAX} onChange={(e) => setHookEdit(e.target.value)} placeholder="Leave empty for no text" autoComplete="off" />
          {hookEdit !== null && (
            <Button variant="ghost" size="sm" className="h-9" onClick={() => setHookEdit(null)}>
              Reset
            </Button>
          )}
        </div>
        {suggestions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Hook suggestions">
            {suggestions.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHookEdit(h)}
                aria-pressed={hook === h}
                className={cn("max-w-full truncate rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40", hook === h ? "border-accent bg-surface-2 text-foreground" : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-foreground")}
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Group label="Shape">
          <Tabs value={aspect} onValueChange={(v) => setAspect(v as CoverAspect)}>
            <TabsList aria-label="Cover shape">
              {COVER_ASPECTS.map((a) => (
                <TabsTrigger key={a.value} value={a.value} className="h-7 px-2.5 text-xs" title={a.sub}>
                  {a.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </Group>
        <Group label="Look">
          <Tabs value={look} onValueChange={(v) => setLook(v as CoverLook)}>
            <TabsList aria-label="Cover look">
              {COVER_LOOKS.map((l) => (
                <TabsTrigger key={l.value} value={l.value} className="h-7 px-2.5 text-xs" title={l.sub}>
                  {l.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </Group>
        {brand.data?.has_logo && (
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeLogo}
                disabled={exporting}
                onChange={(event) => {
                  setLoaded(null);
                  setIncludeLogo(event.target.checked);
                }}
              />
              Include brand logo
            </label>
            {includeLogo && !logo && (
              <p role="status" className="text-xs text-muted">
                {loadingLogo ? "Loading logo..." : "Logo unavailable. The JPG will be saved without it."}
              </p>
            )}
          </div>
        )}
        <Group label="Text position">
          <Tabs value={pos} onValueChange={(v) => setPos(v as TextPos)}>
            <TabsList aria-label="Text position">
              {TEXT_POSITIONS.map((p) => (
                <TabsTrigger key={p.value} value={p.value} className="h-7 px-2.5 text-xs">
                  {p.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </Group>
        <div>
          <Label htmlFor="cover-accent">Accent colour</Label>
          <div className="mt-1.5 flex items-center gap-2">
            <input id="cover-accent" type="color" value={accent} onChange={(e) => setAccentEdit(e.target.value)} className="h-8 w-12 cursor-pointer rounded-md border border-border bg-surface-2 p-1" />
            <span className="text-xs text-muted">{accentEdit === null && brand.data?.accent ? "From your brand kit" : accentEdit === null ? "Hilitr red. Set one in your brand kit." : "Chosen for this cover"}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button variant="primary" size="sm" loading={exporting} disabled={seeking || loadingLogo} onClick={() => void save()}>
          <Download /> Download JPG
        </Button>
        <span className="text-xs text-subtle">
          {info.width} × {info.height}
        </span>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={start}>
          <RotateCw /> Look again
        </Button>
      </div>
      {exportError && (
        <p role="alert" className="text-xs text-danger">
          {exportError}
        </p>
      )}
    </>
  );

  // One return for every stage keeps the <video> in the same place, so moving from scanning to ready never reloads it.
  return (
    <div className={ready ? "space-y-5" : undefined}>
      {hidden}
      {ready ? readyView : body}
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
      {children}
    </div>
  );
}
