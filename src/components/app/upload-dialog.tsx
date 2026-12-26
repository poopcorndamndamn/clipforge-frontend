"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Cpu, FileVideo, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/confirm";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api, errorMessage } from "@/lib/api";
import { blockingReason, detectCaps, type DeviceCaps } from "@/lib/local/capabilities";
import { OwnVideoSteps } from "@/components/app/own-video-steps";
import { ClipWishes, emptyWishes, hasWishes, wishesToRequest, type Wishes } from "@/components/app/clip-wishes";
import { canonicalYoutubeUrl, detectImportLink, startLinkImport } from "@/lib/import-link";
import { addDeviceVideo, canImportOnDevice, importYoutubeOnDevice } from "@/lib/local/device-import";
import { canInstallHelper, helperAvailable } from "@/lib/local/helper";
import { useLocalWork } from "@/lib/local/work";
import { abortRemembered, probeDuration, resumableUpload, unfinishedUploads, type UnfinishedUpload, type UploadProgress } from "@/lib/upload";
import { useApiMutation, useApiQuery, useSession } from "@/lib/session";
import type { Asset, Job, Limits, Project, UploadSessionInfo } from "@/lib/types";
import { cn, formatBytes, formatDuration } from "@/lib/utils";

const DEFAULT_EXTS = [".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"];

export function UploadDialog({ open, onOpenChange, projectId }: { open: boolean; onOpenChange: (o: boolean) => void; projectId?: string }) {
  const { user } = useSession();
  const qc = useQueryClient();
  const router = useRouter();
  const work = useLocalWork();
  const [caps, setCaps] = useState<DeviceCaps | null>(null);
  const [mode, setMode] = useState<"device" | "server">("device");
  const deviceBlocked = caps ? blockingReason(caps) : null;
  const { data: projects } = useApiQuery<Project[]>(["projects", "all-active"], open ? "/projects?status=all" : null);
  const [pid, setPid] = useState(projectId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [transcript, setTranscript] = useState<File | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Asset | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [closeHint, setCloseHint] = useState(false);
  const pauseBtn = useRef<HTMLButtonElement>(null);
  // One controller per kind of work, so pausing an upload never cancels a link import and the other way round.
  const uploadAbort = useRef<AbortController | null>(null);
  const linkAbort = useRef<AbortController | null>(null);
  // False once the page this dialog lives on is gone: a finished import then must not pull the user to another page.
  const mounted = useRef(true);
  // The dialog may be closed while a request is still running: a finished import then must not move the page.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const confirm = useConfirm();
  const limits = useApiQuery<Limits>(["limits"], open ? "/limits" : null, { staleTime: 60_000 });
  const pending = useApiQuery<UploadSessionInfo[]>(["uploads", "pending", pid], open && pid ? `/uploads?project_id=${pid}` : null);
  const maxBytes = limits.data?.max_upload_bytes ?? 2048 * 1024 * 1024;
  const maxMinutes = limits.data?.max_video_minutes ?? 60;
  const EXTS = limits.data?.allowed_extensions ?? DEFAULT_EXTS;

  const [helperOn, setHelperOn] = useState(false);
  useEffect(() => {
    if (!open) return;
    void detectCaps().then((c) => {
      setCaps(c);
      if (blockingReason(c)) setMode("server");
    });
    void helperAvailable({ fresh: true }).then(setHelperOn);
  }, [open]);

  const [wishes, setWishes] = useState<Wishes>(emptyWishes);
  /** Save the owner's optional wishes on the new video before it is processed. A failure here must not lose the video. */
  const saveWishes = async (assetId: string) => {
    if (!hasWishes(wishes)) return;
    try {
      await api.post(`/media/${assetId}/instructions`, wishesToRequest(wishes));
    } catch (e) {
      toast.warning(`Added, but your clip wishes were not saved: ${errorMessage(e)}`);
    }
  };

  const [link, setLink] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkProgress, setLinkProgress] = useState<{ fraction: number; message: string } | null>(null);
  const detected = detectImportLink(link);
  const onDeviceLink = helperOn && !deviceBlocked && !!canonicalYoutubeUrl(link);

  /**
   * A YouTube link: if the helper runs on this computer it downloads the video here and the browser analyses it from there (nothing
   * is uploaded). Otherwise, and for Google Drive links, the server downloads it and processes it like an upload.
   */
  const importLink = async (url: string) => {
    if (!pid) return setError("Choose a project first.");
    setLinkBusy(true);
    setError(null);
    setLinkProgress(null);
    const ctl = new AbortController();
    linkAbort.current = ctl;
    try {
      if (await canImportOnDevice(url)) {
        const video = await importYoutubeOnDevice(url, pid, { title: title.trim() || undefined, signal: ctl.signal, onProgress: (fraction, message) => setLinkProgress({ fraction, message }) });
        await saveWishes(video.asset.id);
        qc.invalidateQueries({ queryKey: ["u", user.id] });
        work.startAnalysis(video.asset, video.src, video.probe);
        if (!mounted.current || !openRef.current) return;
        onOpenChange(false);
        router.push(`/media/${video.asset.id}`);
        return;
      }
      const res = await startLinkImport(url, pid);
      await saveWishes(res.asset.id);
      qc.invalidateQueries({ queryKey: ["u", user.id] });
      // The server keeps downloading on its own; if the dialog was closed meanwhile the video simply shows up in the list.
      if (ctl.signal.aborted || !mounted.current || !openRef.current) return;
      onOpenChange(false);
      router.push(`/media/${res.asset.id}`);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(errorMessage(e));
    } finally {
      if (linkAbort.current === ctl) linkAbort.current = null;
      setLinkBusy(false);
      setLinkProgress(null);
    }
  };

  /** Closing while a link is being imported would silently drop the download, so it needs a yes. An upload in progress has its own Pause button. */
  const requestOpenChange = async (next: boolean) => {
    if (next) return onOpenChange(true);
    if (busy) {
      // Escape or a click outside must not drop a running upload: say why, and move focus to the control that does stop it.
      setCloseHint(true);
      pauseBtn.current?.focus();
      return;
    }
    if (linkBusy && linkProgress) {
      const r = await confirm({
        title: "Stop importing this link?",
        description: "The video is still being downloaded to this device. If you close this window now, that download stops.",
        confirmLabel: "Stop and close",
        tone: "danger",
      });
      if (!r.confirmed) return;
      linkAbort.current?.abort();
    }
    onOpenChange(false);
  };

  // Closing or reloading the tab stops an upload: ask first. (What is already sent stays on the server and can be resumed.)
  useEffect(() => {
    if (!busy || mode !== "server") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, mode]);

  // Say so while the connection is gone: a chunk already on its way can sit there, with the last speed still on screen.
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const check = () => setOffline(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  // On a phone the progress bar starts below the fold of the dialog.
  const showProgress = useCallback((el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest" }), []);

  const [unfinished, setUnfinished] = useState<UnfinishedUpload[]>([]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void unfinishedUploads(user.id).then((found) => {
      if (!cancelled) setUnfinished(found);
    });
    return () => {
      cancelled = true;
    };
  }, [open, user.id]);

  const reset = useCallback(() => {
    setLink("");
    setWishes(emptyWishes);
    setFile(null);
    setTitle("");
    setTranscript(null);
    setProgress(null);
    setError(null);
    setDone(null);
    setBusy(false);
    setNotice(null);
    setCloseHint(false);
  }, []);
  useEffect(() => {
    if (open) {
      reset();
      setPid(projectId ?? "");
    }
  }, [open, projectId, reset]);
  useEffect(() => {
    if (open && !pid && projects?.length) setPid(projects.find((p) => p.status !== "archived")?.id ?? projects[0]!.id);
  }, [open, pid, projects]);

  const pickFile = async (f: File | undefined | null) => {
    if (!f || busy || linkBusy) return; // a drop while something is uploading or importing must not swap the file under it
    const dot = f.name.lastIndexOf(".");
    const ext = dot > 0 ? f.name.slice(dot).toLowerCase() : "";
    if (!ext) return setError(`"${f.name}" has no file extension, so its type is unknown. Use ${EXTS.join(", ")}.`);
    if (!EXTS.includes(ext)) return setError(`Unsupported file type ${ext}. Use ${EXTS.join(", ")}.`);
    if (mode === "server" && f.size > maxBytes) return setError(`That file is ${formatBytes(f.size)}. The limit is ${formatBytes(maxBytes)}.`);
    setError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    if (mode === "server") {
      const d = await probeDuration(f); // best effort: warn before sending gigabytes that the server would refuse
      if (d && d > maxMinutes * 60 + 5) setError(`This video is ${formatDuration(d)} long. The limit is ${maxMinutes} minutes.`);
    }
  };

  /** Device mode: nothing is uploaded. The browser reads the file, registers its details, then analyses it in the background. */
  const submitDevice = async () => {
    if (!file || !pid) return;
    setBusy(true);
    setError(null);
    try {
      const { asset, src, probe } = await addDeviceVideo({ file, title, projectId: pid });
      await saveWishes(asset.id);
      qc.invalidateQueries({ queryKey: ["u", user.id] });
      work.startAnalysis(asset, src, probe);
      onOpenChange(false);
      router.push(`/media/${asset.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (mode === "device") return submitDevice();
    if (!file || !pid) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setCloseHint(false);
    const ctl = new AbortController();
    uploadAbort.current = ctl;
    try {
      const asset = await resumableUpload({
        userId: user.id,
        projectId: pid,
        file,
        meta: { title: title.trim() },
        signal: ctl.signal,
        onProgress: setProgress,
      });
      if (transcript) {
        const fd = new FormData();
        fd.set("file", transcript);
        await api.upload(`/media/${asset.id}/transcript/import`, fd).catch((e) => toast.warning(`Uploaded, but the transcript wasn't imported: ${errorMessage(e)}`));
      }
      await saveWishes(asset.id);
      setDone(asset);
      qc.invalidateQueries({ queryKey: ["u", user.id] });
      if (asset.duplicate_of) toast.warning("This file matches a video you already uploaded.");
    } catch (e) {
      const cancelled = e instanceof Error && e.message === "Upload cancelled";
      if (cancelled) setNotice("Upload paused. Select the same file again to resume where it stopped.");
      else setError(errorMessage(e));
    } finally {
      if (uploadAbort.current === ctl) uploadAbort.current = null;
      setBusy(false);
    }
  };

  const others = (pending.data ?? []).filter((x) => x.filename !== unfinished[0]?.filename);
  const canSubmit = !!file && !!pid && title.trim().length > 0 && !busy && !error?.startsWith("This video is");

  return (
    <Dialog open={open} onOpenChange={(o) => void requestOpenChange(o)}>
      <DialogContent size="lg">
        {done ? (
          <UploadDone asset={done} onClose={() => onOpenChange(false)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add a source video</DialogTitle>
              <DialogDescription>
                {mode === "device"
                  ? "The video stays on your computer. Your own GPU and CPU find the moments and cut the clips."
                  : "Long videos upload in resumable chunks and are processed on the server."}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-5">
              <div>
                <label htmlFor="u-link" className="mb-1.5 block text-[13px] font-medium">
                  Paste a YouTube or Google Drive link
                </label>
                <div className="flex gap-2">
                  <Input
                    id="u-link"
                    value={link}
                    placeholder="https://www.youtube.com/watch?v=…"
                    disabled={linkBusy || busy}
                    onChange={(e) => setLink(e.target.value)}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      if (detectImportLink(text)) {
                        e.preventDefault();
                        setLink(text.trim());
                        void importLink(text.trim()); // pasting a valid link starts the download straight away
                      }
                    }}
                  />
                  <Button variant="secondary" disabled={!detected || !pid} loading={linkBusy} onClick={() => void importLink(link.trim())}>
                    Import
                  </Button>
                </div>
                {linkBusy && linkProgress ? (
                  <div className="mt-2 space-y-1.5" role="status" aria-live="polite">
                    <div className="flex justify-between gap-3 text-xs text-muted">
                      <span>{linkProgress.message}</span>
                      <span className="tabular">{Math.round(linkProgress.fraction * 100)}%</span>
                    </div>
                    <Progress value={linkProgress.fraction} />
                    <Button variant="ghost" size="sm" onClick={() => linkAbort.current?.abort()}>
                      Cancel download
                    </Button>
                  </div>
                ) : (
                  <p className="mt-1 text-[11.5px] text-subtle">
                    {onDeviceLink
                      ? "The helper on this computer downloads it and it never leaves this device. Only import videos you have the right to use."
                      : canonicalYoutubeUrl(link) && canInstallHelper()
                        ? (
                          <>
                            No download helper detected on this computer. YouTube often refuses this from our server (unlike Google Drive) — it may fail.{" "}
                            <Link href="/local-helper" target="_blank" className="underline hover:text-foreground">
                              Set up the free helper on this device
                            </Link>{" "}
                            for reliable imports — entirely optional.
                          </>
                        )
                        : canonicalYoutubeUrl(link)
                          ? "YouTube often refuses this from our server, so it may fail. If it does, save the video to this device and add the file instead. Only import videos you have the right to use."
                          : "The server downloads it for you. Only import videos you have the right to use."}
                  </p>
                )}
                {!linkBusy && !onDeviceLink && canonicalYoutubeUrl(link) && (
                  <details className="mt-2 rounded-lg border border-border bg-surface-2/40 px-3 py-2">
                    <summary className="cursor-pointer text-[12.5px] font-medium">Your own video? How to get the file and add it here</summary>
                    <OwnVideoSteps className="mt-2" />
                  </details>
                )}
              </div>
              {!file && !busy && unfinished[0] && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-surface-2/60 px-3 py-2 text-[12.5px]">
                  <span>
                    <span className="font-medium">{unfinished[0].filename}</span> stopped at {Math.round((unfinished[0].received / Math.max(1, unfinished[0].total)) * 100)}%. Choose the same file again to continue.
                  </span>
                  {(mode !== "server" || pid !== unfinished[0].projectId) && (
                    <Button variant="secondary" size="sm" onClick={() => (setMode("server"), setPid(unfinished[0]!.projectId), setError(null))}>
                      Get ready to resume
                    </Button>
                  )}
                </div>
              )}
              <div role="group" aria-label="Where to process the video" className="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1 text-[13px]">
                {(
                  [
                    ["device", "On this device", "Fastest to start, no upload"],
                    ["server", "Upload to server", "Process in the background"],
                  ] as const
                ).map(([value, label, hint]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    disabled={busy || (value === "device" && !!deviceBlocked)}
                    onClick={() => (setMode(value), setError(null))}
                    className={cn("rounded-md px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50", mode === value ? "bg-surface-3 text-foreground shadow-sm" : "text-muted hover:text-foreground")}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      {value === "device" && <Cpu className="size-3.5 text-accent-strong" />}
                      {label}
                    </span>
                    <span className="block text-[11.5px] text-subtle">{hint}</span>
                  </button>
                ))}
              </div>
              {deviceBlocked && <p className="text-[12.5px] text-warning">{deviceBlocked}</p>}
              <div
                onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => (e.preventDefault(), setDragOver(false), void pickFile(e.dataTransfer.files[0]))}
                className={cn("relative rounded-xl border border-dashed p-5 text-center transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40", dragOver ? "border-accent bg-accent/5" : "border-border-strong bg-surface-2/40")}
              >
                {file ? (
                  <div className="flex items-center gap-3 text-left">
                    <FileVideo className="size-8 shrink-0 text-accent-strong" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{file.name}</div>
                      <div className="text-xs text-muted">{formatBytes(file.size)}</div>
                    </div>
                    {!busy && (
                      <Button variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => (void abortRemembered(user.id, pid, file), setFile(null), setError(null))}>
                        <X />
                      </Button>
                    )}
                  </div>
                ) : (
                  // The plain file input: opens the standard file chooser and also works for assistive tech and automated tests.
                  <label className="block cursor-pointer py-3">
                    <Upload className="mx-auto mb-2 size-6 text-muted" />
                    <span className="text-[13.5px] font-medium">Drop a video here, or </span>
                    <span className="text-[13.5px] font-medium text-accent-strong underline-offset-2 hover:underline">browse</span>
                    <p className="mt-1 text-xs text-subtle">
                      {EXTS.map((e) => e.slice(1).toUpperCase()).join(", ")}
                      {mode === "server" ? ` · up to ${formatBytes(maxBytes)} and ${maxMinutes} minutes` : " · any length, nothing is uploaded"}
                    </p>
                    <input type="file" accept={EXTS.join(",")} className="sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Project" htmlFor="u-project">
                  <Select value={pid} onValueChange={setPid} disabled={busy}>
                    <SelectTrigger id="u-project">
                      <SelectValue placeholder="Choose a project" />
                    </SelectTrigger>
                    <SelectContent>
                      {projects?.filter((p) => p.status !== "archived").map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Title" htmlFor="u-title">
                  <Input id="u-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} disabled={busy} />
                </Field>
                {mode === "server" && (
                  <Field label="Transcript (SRT / VTT)" htmlFor="u-srt" optional hint="Skip speech recognition by supplying captions.">
                    <Input id="u-srt" type="file" accept=".srt,.vtt" disabled={busy} onChange={(e) => setTranscript(e.target.files?.[0] ?? null)} className="file:mr-3 file:border-0 file:bg-transparent file:text-xs file:text-muted" />
                  </Field>
                )}
              </div>
              {busy && progress && (
                <div ref={showProgress} className="space-y-1.5" role="status" aria-live="polite">
                  <div className="flex justify-between gap-3 text-xs text-muted">
                    <span>
                      {offline
                        ? "You are offline. The upload continues when the connection is back."
                        : progress.phase === "finalising"
                        ? "Verifying and inspecting the video…"
                        : progress.retry
                          ? `Connection lost. Retrying (attempt ${progress.retry.attempt}).`
                          : progress.phase === "resuming"
                            ? `Resuming from ${formatBytes(progress.received)}…`
                            : `Uploading ${formatBytes(progress.received)} of ${formatBytes(progress.total)}`}
                      {!offline && progress.phase === "uploading" && !progress.retry && progress.bytesPerSecond > 0 && ` · ${formatBytes(progress.bytesPerSecond)}/s`}
                      {!offline && progress.etaSeconds != null && progress.phase !== "finalising" && progress.etaSeconds > 2 && ` · ${formatDuration(progress.etaSeconds)} left`}
                    </span>
                    <span className="tabular">{Math.round((progress.received / progress.total) * 100)}%</span>
                  </div>
                  <Progress value={progress.received / progress.total} />
                  <p className="text-[11.5px] text-subtle">If your connection drops, the upload resumes by itself. Keep this tab open.</p>
                </div>
              )}
              {!busy && !file && others.length > 0 && (
                <div className="rounded-lg border border-border bg-surface-2/50 px-3 py-2.5 text-[12.5px] text-muted">
                  Unfinished upload{others.length > 1 ? "s" : ""}:{" "}
                  {others.map((x) => `${x.filename} (${Math.round((x.received_bytes / x.size_bytes) * 100)}%)`).join(", ")}. Select the same file again to resume.
                </div>
              )}
              <details open className="group rounded-lg border border-border bg-surface-2/40">
                <summary className="cursor-pointer select-none px-3 py-2.5 text-[13px] font-medium">
                  Describe the clips you want <span className="font-normal text-subtle">(optional)</span>
                  {hasWishes(wishes) && <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[11px] text-accent-strong">set</span>}
                </summary>
                <div className="border-t border-border p-3">
                  <ClipWishes value={wishes} onChange={setWishes} disabled={busy || linkBusy} idPrefix="up" />
                </div>
              </details>
              {notice && !error && (
                <p role="status" className="rounded-lg border border-border bg-surface-2/60 px-3 py-2.5 text-[13px] text-foreground">
                  {notice}
                </p>
              )}
              {closeHint && busy && (
                <p role="status" className="text-[12.5px] text-muted">
                  {mode === "server" ? "Pause the upload to close this window." : "Adding your video. This window closes by itself when it is done."}
                </p>
              )}
              {error && (
                <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
                  {error}
                </div>
              )}
            </DialogBody>
            <DialogFooter>
              {busy && mode === "server" ? (
                <Button ref={pauseBtn} variant="ghost" onClick={() => uploadAbort.current?.abort()}>
                  Pause upload
                </Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={() => void requestOpenChange(false)}>
                  Close
                </Button>
              )}
              <Button variant="primary" disabled={!canSubmit} loading={busy} onClick={submit}>
                {mode === "device" ? "Add & analyse" : "Upload & inspect"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function UploadDone({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const router = useRouter();
  const start = useApiMutation<void, Job>(() => api.post(`/media/${asset.id}/process`, {}), {
    success: "Processing started",
    invalidate: [["media"], ["jobs"], ["dashboard"]],
    onSuccess: () => {
      onClose();
      router.push(`/media/${asset.id}`);
    },
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle2 className="size-5 text-success" /> Upload complete
        </DialogTitle>
        <DialogDescription>
          {asset.title} · {asset.width}×{asset.height} · {Math.round(asset.duration_s ?? 0)}s · {formatBytes(asset.size_bytes)}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {asset.duplicate_of && (
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-[13px]">
            An identical file was already uploaded.{" "}
            <Link className="font-medium underline" href={`/media/${asset.duplicate_of}`} onClick={onClose}>
              View the original
            </Link>
          </div>
        )}
        <p className="text-[13.5px] text-muted">Next, process it: Hilitr transcribes the whole recording, finds scenes and suggests the best moments. This runs in the background and you can leave the page.</p>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
        <Button asChild variant="secondary">
          <Link href={`/media/${asset.id}`} onClick={onClose}>
            Open video
          </Link>
        </Button>
        <Button variant="primary" loading={start.isPending} onClick={() => start.mutate()}>
          Process now
        </Button>
      </DialogFooter>
    </>
  );
}
