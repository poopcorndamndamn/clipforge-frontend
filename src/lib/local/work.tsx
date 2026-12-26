"use client";

/**
 * Runs the heavy jobs (transcribing a video, rendering a clip) on the visitor's own device and keeps them going while they
 * move between pages. A tab must stay open while a job runs: that is the price of using the user's own GPU and CPU.
 */
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";
import { SESSION_ENDED_EVENT } from "@/lib/session-sync";
import type { CaptionLine } from "@/lib/captions";
import type { Asset, Clip, Export, Preset } from "@/lib/types";
import type { FocusTrack } from "@/lib/framing";
import type { Layout } from "@/lib/layouts";
import { analyzeSource, isCancelled } from "./analyze";
import { detectFaces } from "./faces";
import { holdJob, interruptedMessage, reportInterrupted } from "./interrupted";
import type { ProbeResult } from "./probe";
import { readVerdict } from "./benchmark";
import { planEngine } from "./plan";
import { readPrefs } from "./prefs";
import { type ExtrasPlan, type RenderExtras, loadExtras } from "./extras";
import { cardBoxColor, readLook } from "../caption-look";
import { type RenderJob, ensureCardFont, releaseRenderBitmaps, renderClip, saveBlob, sha256Hex } from "./render";
import { type VisualScores, scoreVisual, topicToSee } from "./visual";
import type { VideoSource } from "./source";

export interface LocalTask {
  id: string;
  kind: "analyze" | "render";
  title: string;
  stage: "starting" | "model" | "working" | "saving" | "done" | "error";
  fraction: number;
  detail: string;
  etaS: number | null;
  error?: string;
  href?: string;
  /** Analysis only: how many clips were found, set the moment the suggestions are saved (the crops may still be refined after). */
  clips?: number;
}

interface Work {
  tasks: LocalTask[];
  isAnalyzing: (assetId: string) => boolean;
  startAnalysis: (asset: Asset, src: VideoSource, probe: ProbeResult) => void;
  startRender: (clip: Clip, preset: Preset, src: VideoSource) => void;
  /** Looks for the speaker in a clip on this device and stores the planned camera path. */
  findSpeaker: (clip: Clip, src: VideoSource, signal?: AbortSignal) => Promise<Clip>;
  cancel: (taskId: string) => void;
  dismiss: (taskId: string) => void;
}

const Ctx = createContext<Work | null>(null);

export function useLocalWork(): Work {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLocalWork must be used inside LocalWorkProvider");
  return v;
}

const slug = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "clip";

/** The owner's brand logo as a picture the renderer can draw, or null when there is none (or it cannot be loaded: the clip renders without it). */
async function loadLogo(brand: { logo?: boolean; logo_corner?: "tl" | "tr" | "bl" | "br"; logo_size?: number } | null | undefined): Promise<RenderJob["logo"]> {
  if (!brand?.logo) return null;
  try {
    const res = await fetch("/api/brand/logo", { credentials: "include" });
    if (!res.ok) return null;
    return { image: await createImageBitmap(await res.blob()), corner: brand.logo_corner ?? "tr", size: brand.logo_size ?? 0.16 };
  } catch {
    return null; // a missing logo must never stop a render
  }
}

export function LocalWorkProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const qc = useQueryClient();
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const aborts = useRef(new Map<string, AbortController>());
  const renderQueue = useRef<Promise<void>>(Promise.resolve());

  const patch = useCallback((id: string, p: Partial<LocalTask>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t))), []);
  const add = useCallback((t: LocalTask) => setTasks((all) => [...all.filter((x) => x.id !== t.id), t]), []);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["u", user.id] }), [qc, user.id]);

  // Leaving the signed-in area (sign-out, an expired session, a link to the marketing pages) ends the work: nothing may keep
  // running, or post results without a session, once this provider is gone.
  useEffect(() => {
    const running = aborts.current;
    const stopAll = () => {
      for (const ctl of running.values()) ctl.abort();
    };
    window.addEventListener(SESSION_ENDED_EVENT, stopAll);
    window.addEventListener("cf:unauthorized", stopAll);
    return () => {
      window.removeEventListener(SESSION_ENDED_EVENT, stopAll);
      window.removeEventListener("cf:unauthorized", stopAll);
      stopAll();
    };
  }, []);

  // Closing the tab would stop the work: ask first while something is running.
  const busy = tasks.some((t) => t.stage !== "done" && t.stage !== "error");
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  // A reload or a closed tab ends on-device work without the server hearing of it, which would leave a video "processing" and a
  // render "rendering" for hours. Report what no tab is running any more: on arrival, and again when the connection comes back.
  useEffect(() => {
    const sweep = async () => {
      const reported = await reportInterrupted(user.id, (job) =>
        api
          .post(job.kind === "analyze" ? `/media/${job.id}/local-analysis/failed` : `/exports/${job.id}/local-fail`, { error: interruptedMessage(job.kind) })
          .catch((e) => {
            if (e instanceof ApiError && (e.status === 404 || e.status === 409)) return; // it is gone: nothing left to tell
            throw e;
          }),
      );
      if (!reported) return;
      toast.message("Work on this computer was interrupted", { description: "Run it again from the video or the clip.", id: "local-interrupted" });
      void refresh();
    };
    const run = () => void sweep().catch((e) => console.warn("Could not report interrupted work:", e));
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [user.id, refresh]);

  const findSpeaker = useCallback(async (clip: Clip, src: VideoSource, signal?: AbortSignal): Promise<Clip> => {
    const found = await detectFaces(src, clip.start_s, clip.end_s, { signal, onNote: (note) => toast.message(note, { id: "object-finder-note" }) });
    return api.post<Clip>(`/clips/${clip.id}/framing`, { width: found.width, height: found.height, samples: found.samples });
  }, []);

  const startAnalysis = useCallback(
    (asset: Asset, src: VideoSource, probe: ProbeResult) => {
      const id = `analyze:${asset.id}`;
      if (aborts.current.has(id)) return;
      const ctl = new AbortController();
      aborts.current.set(id, ctl);
      add({ id, kind: "analyze", title: asset.title, stage: "starting", fraction: 0, detail: "Starting", etaS: null, href: `/media/${asset.id}` });
      const plan = planEngine(readPrefs(), readVerdict(), typeof navigator !== "undefined" && "gpu" in navigator);
      let workStart = 0;
      void (async () => {
        const finish = await holdJob({ kind: "analyze", id: asset.id, userId: user.id });
        let told = false; // whether the server knows how this ended
        try {
          const result = await analyzeSource(src, probe, {
            language: "auto", // detect per block; Hindi is turned into Roman letters on the server
            size: plan.size,
            useGpu: plan.useGpu,
            cpuWorkers: plan.cpuWorkers,
            signal: ctl.signal,
            onModelDownload: (d) => {
              const pct = d.totalBytes ? Math.round((d.loadedBytes / d.totalBytes) * 100) : 0;
              patch(id, { stage: "model", detail: pct > 0 && pct < 100 ? `Downloading the speech model (first time only): ${pct}%` : "Starting the speech engine on your device" });
            },
            onProgress: (fraction, stage, detail) => {
              if (stage === "transcribe" && !workStart) workStart = performance.now();
              const elapsed = workStart ? (performance.now() - workStart) / 1000 : 0;
              patch(id, { stage: "working", fraction, detail, etaS: fraction > 0.04 && fraction < 1 ? (elapsed * (1 - fraction)) / fraction : null });
            },
          });
          // If the owner asked for something to SEE ("clips full of cars"), look at the pictures too: the words may never mention it.
          let visual: VisualScores | undefined;
          try {
            const topic = topicToSee((await api.get<Asset>(`/media/${asset.id}`)).preferences);
            if (topic) {
              patch(id, { stage: "working", fraction: 0, detail: `Looking for “${topic}” on screen`, etaS: null });
              visual = await scoreVisual(src, probe.duration_s, topic, { signal: ctl.signal, onProgress: (f, detail) => patch(id, { stage: "working", fraction: f, detail, etaS: null }) });
            }
          } catch (e) {
            if (isCancelled(e)) throw e;
            console.warn("Picture search skipped:", e); // the clips are still found from what is said
          }
          patch(id, { stage: "saving", fraction: 1, detail: "Finding the best moments", etaS: null });
          await api.post(`/media/${asset.id}/local-analysis`, {
            visual,
            engine: result.engine,
            language: result.language,
            segments: result.segments,
            silences: result.silences,
            scenes: result.scenes,
          });
          told = true;
          finish(true);
          // The suggestions are saved: say so now, on this page, before the slower crop work below. The clips are already usable.
          let suggested: Clip[] = [];
          try {
            suggested = (await api.get<Clip[]>(`/clips?asset_id=${asset.id}`)).filter((c) => c.status === "suggested");
          } catch (e) {
            console.warn("Could not list the new clips:", e); // the banner then just says "ready" without a number
          }
          void refresh();
          patch(id, { stage: "working", fraction: 1, clips: suggested.length, detail: "Making each crop follow the people", etaS: null });
          toast.success(suggested.length ? `${suggested.length} clip${suggested.length === 1 ? " is" : "s are"} ready from “${asset.title}”` : `“${asset.title}” is ready`, {
            description: "You can preview them now. The crops keep getting smarter in the background.",
            id: `clips-ready:${asset.id}`,
          });
          // Now look for people and the speaker in each clip so the 9:16 crop can follow them. A failure here (no WebAssembly,
          // a hiccup) only means a plain centre crop, never a failed analysis.
          try {
            const todo = suggested.filter((c) => !c.framing);
            for (const [n, clip] of todo.entries()) {
              if (ctl.signal.aborted) break;
              patch(id, { stage: "working", fraction: n / todo.length, detail: `Finding the people and the speaker in clip ${n + 1} of ${todo.length}`, etaS: null });
              await findSpeaker(clip, src, ctl.signal);
            }
          } catch (e) {
            if (!isCancelled(e)) console.warn("Speaker analysis skipped:", e);
          }
          patch(id, { stage: "done", fraction: 1, clips: suggested.length, detail: `${suggested.length} clips ready · ${result.segments.length} phrases transcribed on your device` });
        } catch (e) {
          const message = isCancelled(e) ? "Analysis was cancelled" : errorMessage(e);
          // Tell the server so the video stops showing as "processing"; the user can simply run the analysis again.
          const sent = await api.post(`/media/${asset.id}/local-analysis/failed`, { error: message }).then(() => true, () => false);
          told = told || sent;
          if (isCancelled(e)) {
            setTasks((all) => all.filter((t) => t.id !== id));
            toast.message("Analysis cancelled");
          } else {
            patch(id, { stage: "error", error: message, detail: "Failed" });
            toast.error(message);
          }
        } finally {
          finish(told);
          aborts.current.delete(id);
          void refresh();
        }
      })();
    },
    [add, patch, refresh, findSpeaker, user.id],
  );

  const startRender = useCallback(
    (clip: Clip, preset: Preset, src: VideoSource) => {
      const taskId = `render:${clip.id}:${preset.id}:${Date.now()}`;
      const ctl = new AbortController();
      aborts.current.set(taskId, ctl);
      add({ id: taskId, kind: "render", title: clip.title, stage: "starting", fraction: 0, detail: "Waiting for the render queue", etaS: null, href: `/editor/${clip.id}` });
      const run = async () => {
        if (ctl.signal.aborted) {
          // Cancelled while it waited in the queue: leave the queue and the task list, nothing was started.
          aborts.current.delete(taskId);
          setTasks((all) => all.filter((t) => t.id !== taskId));
          return;
        }
        let exportId: string | null = null;
        let finish: (told: boolean) => void = () => undefined;
        let told = false;
        let logo: RenderJob["logo"] = null;
        let extras: RenderExtras | null = null;
        try {
          const exp = await api.post<Export>("/exports", { clip_id: clip.id, preset: preset.id, mode: "local" });
          exportId = exp.id;
          finish = await holdJob({ kind: "render", id: exp.id, userId: user.id });
          void refresh();
          const cfg = exp.local_config as {
            start_s: number; end_s: number; reframe_mode: Layout; focus_x: number; focus_y: number; zoom: number;
            subtitles_enabled: boolean; subtitle_position: "top" | "middle" | "bottom"; subtitle_size: number; caption_style?: string; layout?: CaptionLine[] | null; title: string; title_overlay: boolean;
            cues: { start: number; end: number; text: string }[];
            framing?: { track?: number[][] } | null;
            keep?: [number, number][] | null;
            bleeps?: [number, number][] | null;
            brand?: { logo?: boolean; logo_corner?: "tl" | "tr" | "bl" | "br"; logo_size?: number } | null;
            extras_plan?: ExtrasPlan | null;
          } | null;
          if (!cfg) throw new Error("The server did not return the clip settings.");
          const t0 = performance.now();
          patch(taskId, { stage: "working", detail: "Rendering on your GPU/CPU" });
          logo = await loadLogo(cfg.brand);
          extras = cfg.extras_plan ? await loadExtras(exp.id, cfg.extras_plan) : null;
          const look = readLook(clip.id);
          if (look === "card") await ensureCardFont();
          for (const note of cfg.extras_plan?.notes ?? []) toast.message(note);
          const out = await renderClip({
            src,
            preset: { id: preset.id, width: preset.width, height: preset.height, fps: preset.fps },
            start_s: cfg.start_s, end_s: cfg.end_s, reframe_mode: cfg.reframe_mode, focus_x: cfg.focus_x, focus_y: cfg.focus_y, zoom: cfg.zoom,
            track: (cfg.framing?.track as FocusTrack | undefined) ?? null,
            cues: cfg.cues, subtitles: cfg.subtitles_enabled, subtitle_position: cfg.subtitle_position, subtitle_size: cfg.subtitle_size, layout: cfg.layout ?? [],
            style: cfg.caption_style ?? clip.caption_style, look, lookBox: cardBoxColor((clip.caption_opts as { highlight?: string } | null | undefined)?.highlight),
            title: cfg.title_overlay ? cfg.title : null,
            keep: cfg.keep ?? null, bleeps: cfg.bleeps ?? null, logo, extras,
            fileStem: slug(clip.title),
            signal: ctl.signal,
            onProgress: (fraction) => {
              const elapsed = (performance.now() - t0) / 1000;
              patch(taskId, { fraction, detail: `Rendering ${Math.round(fraction * 100)}%`, etaS: fraction > 0.05 ? (elapsed * (1 - fraction)) / fraction : null });
            },
          });
          patch(taskId, { stage: "saving", fraction: 1, detail: "Saving the file", etaS: null });
          saveBlob(out.blob, out.filename);
          await api.post(`/exports/${exp.id}/local-complete`, { size_bytes: out.blob.size, duration_s: out.duration_s, sha256: await sha256Hex(out.blob) });
          told = true;
          patch(taskId, { stage: "done", detail: `Saved ${out.filename} to your downloads` });
          toast.success(`Rendered on your device: ${out.filename}`);
        } catch (e) {
          const cancelled = ctl.signal.aborted;
          const message = cancelled ? "Cancelled" : errorMessage(e);
          if (exportId) told = await api.post(`/exports/${exportId}/local-fail`, { error: message }).then(() => true, () => told);
          if (cancelled) setTasks((all) => all.filter((t) => t.id !== taskId));
          else {
            patch(taskId, { stage: "error", error: message, detail: "Failed" });
            toast.error(message);
          }
        } finally {
          releaseRenderBitmaps({ logo, extras }); // renderClip frees them too; this covers a failure before it started
          finish(told);
          aborts.current.delete(taskId);
          void refresh();
        }
      };
      // One render at a time: parallel encodes only fight over the same GPU.
      renderQueue.current = renderQueue.current.then(run, run);
    },
    [add, patch, refresh, user.id],
  );

  const cancel = useCallback((id: string) => {
    const ctl = aborts.current.get(id);
    if (!ctl) return;
    ctl.abort();
    // A render still waiting in the queue has nothing to stop: take it off the list now instead of when its turn comes.
    setTasks((all) => all.filter((t) => !(t.id === id && t.kind === "render" && t.stage === "starting")));
  }, []);
  const dismiss = useCallback((id: string) => setTasks((all) => all.filter((t) => t.id !== id)), []);
  const isAnalyzing = useCallback((assetId: string) => tasks.some((t) => t.id === `analyze:${assetId}` && t.stage !== "done" && t.stage !== "error"), [tasks]);

  const value = useMemo<Work>(() => ({ tasks, isAnalyzing, startAnalysis, startRender, findSpeaker, cancel, dismiss }), [tasks, isAnalyzing, startAnalysis, startRender, findSpeaker, cancel, dismiss]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
