"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Asset } from "@/lib/types";
import { type VideoSource, matchesAsset, pickVideo, recallFile, rememberSource } from "./source";

export interface ResolvedSource {
  /** Where the browser reads the original from for analysis and rendering, or null until the user provides the file. */
  src: VideoSource | null;
  /** A URL a <video> element can play (a local object URL, or the server's proxy). */
  previewUrl: string | null;
  /** True for a device-only video whose file this tab does not have yet. */
  needsFile: boolean;
  /** Ask the user to pick the file again (must be called from a click). */
  chooseFile: () => Promise<{ ok: boolean; file?: File; message?: string }>;
}

/** Resolves how to read a video: from the user's disk (device-only assets) or from the server (uploaded assets). */
export function useVideoSource(asset: Asset | undefined): ResolvedSource {
  const isLocal = !!asset?.source_local;
  const assetId = asset?.id;
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let live = true;
    if (!assetId || !isLocal) return;
    void recallFile(assetId, { allowPrompt: false }).then((f) => live && setFile(f));
    return () => {
      live = false;
    };
  }, [assetId, isLocal]);

  const objectUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    if (!objectUrl) return;
    return () => URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);

  const chooseFile = useCallback(async () => {
    if (!asset) return { ok: false, message: "Video not loaded yet." };
    // Re-use a remembered file handle first: one click re-grants read access without opening the picker.
    const remembered = await recallFile(asset.id, { allowPrompt: true });
    if (remembered) {
      setFile(remembered);
      return { ok: true, file: remembered };
    }
    const picked = await pickVideo();
    if (!picked) return { ok: false };
    if (!matchesAsset(picked.file, asset)) {
      return { ok: false, message: `That file (${picked.file.name}) does not look like the video this project was made from (${asset.original_filename}).` };
    }
    await rememberSource(asset.id, picked);
    setFile(picked.file);
    return { ok: true, file: picked.file };
  }, [asset]);

  if (!asset) return { src: null, previewUrl: null, needsFile: false, chooseFile };
  if (isLocal) return { src: file ? { kind: "file", file } : null, previewUrl: objectUrl, needsFile: !file, chooseFile };
  return { src: { kind: "url", url: `/api/media/${asset.id}/stream?variant=original` }, previewUrl: `/api/media/${asset.id}/stream`, needsFile: false, chooseFile };
}
