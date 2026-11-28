"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileVideo, ShieldCheck, Upload, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Progress } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api, errorMessage } from "@/lib/api";
import { abortRemembered, probeDuration, resumableUpload, type UploadProgress } from "@/lib/upload";
import { SOURCE_TYPES } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Asset, Licence, Limits, Project, UploadSessionInfo } from "@/lib/types";
import { cn, formatBytes, formatDuration } from "@/lib/utils";

const DEFAULT_EXTS = [".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"];

export function UploadDialog({ open, onOpenChange, projectId }: { open: boolean; onOpenChange: (o: boolean) => void; projectId?: string }) {
  const { wid, can } = useSession();
  const qc = useQueryClient();
  const { data: projects } = useWsQuery<Project[]>(["projects", "all-active"], open ? "/projects?status=all" : null);
  const [pid, setPid] = useState(projectId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [sourceType, setSourceType] = useState("self_produced");
  const [provenance, setProvenance] = useState("");
  const [transcript, setTranscript] = useState<File | null>(null);
  const [declared, setDeclared] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Asset | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const limits = useWsQuery<Limits>(["limits"], open ? "/limits" : null, { staleTime: 60_000 });
  const pending = useWsQuery<UploadSessionInfo[]>(["uploads", "pending", pid], open && pid ? `/uploads?project_id=${pid}` : null);
  const maxBytes = limits.data?.max_upload_bytes ?? 2048 * 1024 * 1024;
  const maxMinutes = limits.data?.max_video_minutes ?? 60;
  const EXTS = limits.data?.allowed_extensions ?? DEFAULT_EXTS;

  const reset = useCallback(() => {
    setFile(null);
    setTitle("");
    setProvenance("");
    setTranscript(null);
    setDeclared(false);
    setProgress(null);
    setError(null);
    setDone(null);
    setBusy(false);
    setSourceType("self_produced");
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
    if (!f) return;
    const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
    if (!EXTS.includes(ext)) return setError(`Unsupported file type ${ext || ""}. Use ${EXTS.join(", ")}.`);
    if (f.size > maxBytes) return setError(`That file is ${formatBytes(f.size)}. The limit for this workspace is ${formatBytes(maxBytes)}.`);
    setError(null);
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
    const d = await probeDuration(f); // best effort: warn before sending gigabytes that the server would refuse
    if (d && d > maxMinutes * 60 + 5) setError(`This video is ${formatDuration(d)} long. The limit is ${maxMinutes} minutes.`);
  };

  const submit = async () => {
    if (!file || !pid) return;
    setBusy(true);
    setError(null);
    abort.current = new AbortController();
    try {
      const asset = await resumableUpload({
        wid,
        projectId: pid,
        file,
        meta: { title: title.trim(), source_type: sourceType, provenance_notes: provenance },
        signal: abort.current.signal,
        onProgress: setProgress,
      });
      if (transcript) {
        const fd = new FormData();
        fd.set("file", transcript);
        await api.upload(`/workspaces/${wid}/media/${asset.id}/transcript/import`, fd).catch((e) => toast.warning(`Uploaded, but the transcript wasn't imported: ${errorMessage(e)}`));
      }
      setDone(asset);
      qc.invalidateQueries({ queryKey: ["ws", wid] });
      if (asset.duplicate_of) toast.warning("This file matches an existing asset in your workspace.");
    } catch (e) {
      const cancelled = e instanceof Error && e.message === "Upload cancelled";
      setError(cancelled ? "Upload paused. Select the same file again to resume where it stopped." : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const canSubmit = !!file && !!pid && title.trim().length > 0 && declared && !busy;

  return (
    <Dialog open={open} onOpenChange={(o) => (busy ? undefined : onOpenChange(o))}>
      <DialogContent size="lg">
        {done ? (
          <UploadDone asset={done} canRegister={can("rights:write")} onClose={() => onOpenChange(false)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Upload source video</DialogTitle>
              <DialogDescription>Only upload content you own or are authorised to process. Files stay on your server.</DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-5">
              <div
                onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => (e.preventDefault(), setDragOver(false), void pickFile(e.dataTransfer.files[0]))}
                className={cn("relative rounded-xl border border-dashed p-5 text-center transition-colors", dragOver ? "border-accent bg-accent/5" : "border-border-strong bg-surface-2/40")}
              >
                {file ? (
                  <div className="flex items-center gap-3 text-left">
                    <FileVideo className="size-8 shrink-0 text-accent-strong" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{file.name}</div>
                      <div className="text-xs text-muted">{formatBytes(file.size)}</div>
                    </div>
                    {!busy && (
                      <Button variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => (void abortRemembered(wid, pid, file), setFile(null), setError(null))}>
                        <X />
                      </Button>
                    )}
                  </div>
                ) : (
                  <label className="block cursor-pointer py-3">
                    <Upload className="mx-auto mb-2 size-6 text-muted" />
                    <span className="text-[13.5px] font-medium">Drop a video here, or </span>
                    <span className="text-[13.5px] font-medium text-accent-strong underline-offset-2 hover:underline">browse</span>
                    <p className="mt-1 text-xs text-subtle">
                      {EXTS.map((e) => e.slice(1).toUpperCase()).join(", ")} · up to {formatBytes(maxBytes)} and {maxMinutes} minutes
                    </p>
                    <input type="file" accept={EXTS.join(",")} className="sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
                  </label>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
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
                <Field label="Source" htmlFor="u-source" hint="How did you obtain this footage?">
                  <Select value={sourceType} onValueChange={setSourceType} disabled={busy}>
                    <SelectTrigger id="u-source">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOURCE_TYPES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Transcript (SRT / VTT)" htmlFor="u-srt" optional hint="Skip speech recognition by supplying captions.">
                  <Input id="u-srt" type="file" accept=".srt,.vtt" disabled={busy} onChange={(e) => setTranscript(e.target.files?.[0] ?? null)} className="file:mr-3 file:border-0 file:bg-transparent file:text-xs file:text-muted" />
                </Field>
              </div>
              <Field label="Provenance notes" htmlFor="u-prov" optional hint="Where did it come from? Contract references, release forms, capture details.">
                <Textarea id="u-prov" rows={2} value={provenance} onChange={(e) => setProvenance(e.target.value)} maxLength={4000} disabled={busy} />
              </Field>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface-2/50 p-3.5">
                <Checkbox checked={declared} onCheckedChange={(v) => setDeclared(v === true)} className="mt-0.5" disabled={busy} aria-label="Rights declaration" />
                <span className="text-[13px] leading-relaxed">
                  <span className="font-medium">I own this content or am authorised to process it.</span>{" "}
                  <span className="text-muted">This declaration is recorded with my name and the time of upload.</span>
                </span>
              </label>

              {busy && progress && (
                <div className="space-y-1.5" role="status" aria-live="polite">
                  <div className="flex justify-between gap-3 text-xs text-muted">
                    <span>
                      {progress.phase === "finalising"
                        ? "Verifying and inspecting the video…"
                        : progress.retry
                          ? `Connection problem — retrying (attempt ${progress.retry.attempt})…`
                          : progress.phase === "resuming"
                            ? `Resuming from ${formatBytes(progress.received)}…`
                            : `Uploading ${formatBytes(progress.received)} of ${formatBytes(progress.total)}`}
                      {progress.phase === "uploading" && !progress.retry && progress.bytesPerSecond > 0 && ` · ${formatBytes(progress.bytesPerSecond)}/s`}
                      {progress.etaSeconds != null && progress.phase !== "finalising" && progress.etaSeconds > 2 && ` · ${formatDuration(progress.etaSeconds)} left`}
                    </span>
                    <span className="tabular">{Math.round((progress.received / progress.total) * 100)}%</span>
                  </div>
                  <Progress value={progress.received / progress.total} />
                  <p className="text-[11.5px] text-subtle">Safe to lose connection: the upload resumes where it stopped. Keep this tab open.</p>
                </div>
              )}
              {!busy && (pending.data?.length ?? 0) > 0 && !file && (
                <div className="rounded-lg border border-border bg-surface-2/50 px-3 py-2.5 text-[12.5px] text-muted">
                  Unfinished upload{pending.data!.length > 1 ? "s" : ""}:{" "}
                  {pending.data!.map((u) => `${u.filename} (${Math.round((u.received_bytes / u.size_bytes) * 100)}%)`).join(", ")}. Select the same file again to resume.
                </div>
              )}
              {error && (
                <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
                  {error}
                </div>
              )}
            </DialogBody>
            <DialogFooter>
              {busy ? (
                <Button variant="ghost" onClick={() => abort.current?.abort()}>
                  Pause upload
                </Button>
              ) : (
                <Button variant="ghost" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
              )}
              <Button variant="primary" disabled={!canSubmit} loading={busy} onClick={submit}>
                Upload &amp; inspect
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function UploadDone({ asset, canRegister, onClose }: { asset: Asset; canRegister: boolean; onClose: () => void }) {
  const [holder, setHolder] = useState("");
  const [owned, setOwned] = useState(false);
  const register = useWsMutation<void, Licence>(
    (wid) =>
      api.post(`/workspaces/${wid}/licences`, {
        reference: `OWN-${asset.id.slice(0, 8).toUpperCase()}`,
        title: `Ownership: ${asset.title}`.slice(0, 300),
        licence_type: "owned",
        asset_ids: [asset.id],
        derivative_rights: true,
        worldwide: true,
        permitted_uses: ["social_short_form", "promotional", "educational", "internal_review", "broadcast", "paid_advertising"],
        terms_notes: holder ? `Owned by ${holder}. Registered at upload.` : "Owned content registered at upload.",
        activate_now: true,
      }),
    { success: "Ownership registered — ready to process", invalidate: [["media"], ["licences"], ["rights"], ["dashboard"]], onSuccess: onClose },
  );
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
            An identical file already exists in this workspace.{" "}
            <Link className="font-medium underline" href={`/media/${asset.duplicate_of}`} onClick={onClose}>
              View the original
            </Link>
          </div>
        )}
        <div className="rounded-xl border border-border bg-surface-2/50 p-4">
          <div className="mb-1 flex items-center gap-2 text-[13.5px] font-medium">
            <ShieldCheck className="size-4 text-accent-strong" /> Next: register rights
          </div>
          <p className="mb-3 text-[13px] text-muted">Processing is locked until this asset has a rights record. Every clip you create is linked to it.</p>
          {canRegister ? (
            <div className="space-y-3">
              <label className="flex cursor-pointer items-start gap-3 text-[13px]">
                <Checkbox checked={owned} onCheckedChange={(v) => setOwned(v === true)} className="mt-0.5" aria-label="We own this content outright" />
                <span>We own this content outright (all uses, worldwide, with derivative rights)</span>
              </label>
              {owned && (
                <Field label="Rights holder" htmlFor="u-holder" optional>
                  <Input id="u-holder" value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Company or person who owns it" />
                </Field>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!owned} loading={register.isPending} onClick={() => register.mutate()}>
                  Register ownership
                </Button>
                <Button asChild variant="secondary">
                  <Link href={`/rights?new=1&asset=${asset.id}`} onClick={onClose}>
                    Add a third-party licence…
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[13px]">Ask a rights manager or admin to register the licence for this asset.</p>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
        <Button asChild variant="secondary">
          <Link href={`/media/${asset.id}`} onClick={onClose}>
            Open asset
          </Link>
        </Button>
      </DialogFooter>
    </>
  );
}
