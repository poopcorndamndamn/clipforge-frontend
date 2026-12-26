"use client";

import { useCallback, useEffect, useState } from "react";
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
    setFile(null); // another asset must never show the previous asset's file
    if (!assetId || !isLocal) return;
    void recallFile(assetId, { allowPrompt: false }).then((f) => live && setFile(f));
    return () => {
      live = false;
    };
  }, [assetId, isLocal]);

  // The object URL is created and revoked by the same effect, so StrictMode's extra mount/unmount cycle (or a discarded render)
  // can neither revoke a URL that is still on screen nor leak one.
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setObjectUrl(null);
    };
  }, [file]);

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
