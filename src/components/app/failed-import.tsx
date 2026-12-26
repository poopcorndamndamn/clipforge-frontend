"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Cpu, Download, RefreshCw, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HelperOfferDialog } from "@/components/app/helper-offer-dialog";
import { OwnVideoSteps } from "@/components/app/own-video-steps";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { errorMessage } from "@/lib/api";
import { canonicalYoutubeUrl, isPlaceholderTitle } from "@/lib/import-link";
import { blockingReason, detectCaps } from "@/lib/local/capabilities";
import { importYoutubeOnDevice } from "@/lib/local/device-import";
import { HelperError, canInstallHelper, helperAvailable } from "@/lib/local/helper";
import { useHelperWatch } from "@/lib/local/use-helper-watch";
import { useLocalWork } from "@/lib/local/work";
import { useSession } from "@/lib/session";
import type { Asset } from "@/lib/types";

/**
 * What a video's page shows when its link import failed. When YouTube was the reason, it offers the download helper (every
 * visit, until the helper answers) and then imports the same link again on this computer.
 */
export function FailedImport({ asset, onAddFile, onRetry, retrying }: { asset: Asset; onAddFile: () => void; onRetry: () => void; retrying: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useSession();
  const work = useLocalWork();
  const state = (asset.pipeline_state as Record<string, { detail?: string; url?: string }>).import;
  // The fixed messages for a YouTube-refused download (server or helper) name YouTube; other reasons (private, too large, network) do not.
  const blockedByYoutube = !!state?.detail?.includes("YouTube");
  const sourceUrl = blockedByYoutube && state?.url ? canonicalYoutubeUrl(state.url) : null;

  // null: not checked, or this browser could not process the video on the device anyway.
  const [helperOn, setHelperOn] = useState<boolean | null>(null);
  const [offer, setOffer] = useState(false);
  const [downloadClicked, setDownloadClicked] = useState(false);
  useEffect(() => {
    if (!sourceUrl) return;
    let cancelled = false;
    void Promise.all([detectCaps(), helperAvailable({ fresh: true })]).then(([caps, on]) => {
      if (cancelled || blockingReason(caps)) return;
      setHelperOn(on);
      if (!on && canInstallHelper()) setOffer(true);
    });
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);
  const waiting = downloadClicked && helperOn === false;
  // Keep looking even before Download is clicked: the helper may be installed from the "How it works" tab, or allowed late.
  useHelperWatch(helperOn === false && canInstallHelper(), () => setHelperOn(true));

  const [progress, setProgress] = useState<{ fraction: number; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  // Leaving the page keeps the download going (the analysis starts anyway), but must not pull the person back afterwards.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const importHere = async () => {
    if (!sourceUrl || running.current) return;
    const ctl = new AbortController();
    running.current = ctl;
    setError(null);
    setProgress({ fraction: 0, message: "Starting the download" });
    try {
      const video = await importYoutubeOnDevice(sourceUrl, asset.project_id, {
        title: isPlaceholderTitle(asset.title) ? undefined : asset.title,
        signal: ctl.signal,
        onProgress: (fraction, message) => setProgress({ fraction, message }),
      });
      void qc.invalidateQueries({ queryKey: ["u", user.id] });
      work.startAnalysis(video.asset, video.src, video.probe);
      if (mounted.current) router.push(`/media/${video.asset.id}`);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError(errorMessage(e));
        if (e instanceof HelperError && e.code === "unreachable") setHelperOn(false);
      }
    } finally {
      running.current = null;
      setProgress(null);
    }
  };

  return (
    <>
      <p className="max-w-md text-[13.5px] text-danger">{state?.detail ?? "The download failed."}</p>
      <p role="status" aria-live="polite" className="max-w-md text-[13px] empty:sr-only">
        {helperOn ? "The download helper is running on this computer. Import the same link again from here. This failed entry stays until you delete it." : ""}
      </p>
      {progress ? (
        <div className="w-full max-w-md space-y-1.5">
          <div className="flex justify-between gap-3 text-xs text-muted">
            <span role="status" aria-live="polite" className="text-left">
              {progress.message}
            </span>
            <span className="tabular">{Math.round(progress.fraction * 100)}%</span>
          </div>
          <Progress value={progress.fraction} />
          <Button variant="ghost" size="sm" onClick={() => running.current?.abort()}>
            Cancel download
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {helperOn && (
            <Button variant="primary" onClick={() => void importHere()}>
              <Cpu /> Import on this computer
            </Button>
          )}
          <Button variant={helperOn ? "secondary" : "primary"} onClick={onAddFile}>
            <Upload /> Add the video file
          </Button>
          <Button variant="secondary" loading={retrying} onClick={onRetry}>
            <RefreshCw /> Retry download
          </Button>
          {helperOn === false && canInstallHelper() && (
            <Button variant="secondary" onClick={() => setOffer(true)}>
              <Download /> Get the download helper
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="max-w-md text-[13px] text-danger">
          {error}
        </p>
      )}
      <p className="max-w-md text-xs text-subtle">Tip: a Google Drive link (anyone with the link) imports without this problem.</p>
      <details open={blockedByYoutube} className="w-full max-w-md rounded-lg border border-border bg-surface px-4 py-3">
        <summary className="cursor-pointer text-left text-[13px] font-medium">Your own YouTube video? How to get the file</summary>
        <OwnVideoSteps className="mt-3" />
      </details>
      <HelperOfferDialog
        open={offer}
        onOpenChange={setOffer}
        status={helperOn ? "found" : waiting ? "waiting" : "idle"}
        onDownload={() => setDownloadClicked(true)}
        onImport={() => void importHere()}
      />
    </>
  );
}
