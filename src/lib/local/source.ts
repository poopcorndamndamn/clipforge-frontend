/**
 * Where the bytes of a video come from when the browser does the work.
 *
 * - "local" assets live only on the user's device. The File is kept in memory for this tab; after a reload the user selects
 *   the same file again (a remembered file handle is also honoured if one exists).
 * - "uploaded" assets live on the server; the browser streams them with HTTP range requests instead of downloading them whole.
 */
import type { Input } from "mediabunny";

export type VideoSource = { kind: "file"; file: File } | { kind: "url"; url: string };

const memory = new Map<string, File>();
const DB_NAME = "clipforge-local";
const STORE = "handles";

type PermissionedHandle = FileSystemFileHandle & {
  queryPermission?: (d: { mode: "read" }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: "read" }) => Promise<PermissionState>;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
}

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    });
  } catch {
    // Private windows and some embedded browsers block IndexedDB: the file simply is not remembered across visits.
    return undefined;
  }
}

export interface PickedVideo {
  file: File;
  handle?: FileSystemFileHandle;
}

/**
 * Opens the standard file chooser. The Chromium "quick picker" (showOpenFilePicker) is deliberately not used: it refuses
 * some files that the standard chooser opens fine (cloud-only OneDrive items, protected folders), and what it adds
 * (remembering the file between visits) is not worth a failed import.
 */
export async function pickVideo(): Promise<PickedVideo | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*,.mkv,.mov,.m4v,.avi";
    input.onchange = () => resolve(input.files?.[0] ? { file: input.files[0] } : null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function rememberSource(assetId: string, picked: PickedVideo): Promise<void> {
  memory.set(assetId, picked.file);
  if (picked.handle) await idb("readwrite", (s) => s.put(picked.handle, assetId));
}

export function rememberFile(assetId: string, file: File): void {
  memory.set(assetId, file);
}

/** The file for a local asset if this device still has it. May ask the browser for read permission (needs a click). */
export async function recallFile(assetId: string, opts: { allowPrompt: boolean }): Promise<File | null> {
  const mem = memory.get(assetId);
  if (mem) return mem;
  const handle = (await idb<PermissionedHandle>("readonly", (s) => s.get(assetId) as IDBRequest<PermissionedHandle>)) ?? null;
  if (!handle) return null;
  try {
    let perm = (await handle.queryPermission?.({ mode: "read" })) ?? "prompt";
    if (perm !== "granted" && opts.allowPrompt) perm = (await handle.requestPermission?.({ mode: "read" })) ?? "denied";
    if (perm !== "granted") return null;
    const file = await handle.getFile();
    memory.set(assetId, file);
    return file;
  } catch {
    return null; // file moved or deleted
  }
}

export async function forgetSource(assetId: string): Promise<void> {
  memory.delete(assetId);
  await idb("readwrite", (s) => s.delete(assetId));
}

/** True when `file` plausibly is the video this asset was made from. */
export function matchesAsset(file: File, asset: { original_filename: string; size_bytes: number }): boolean {
  return file.size === asset.size_bytes || file.name === asset.original_filename;
}

/** mediabunny is loaded on demand so it never runs during server rendering and stays out of pages that do not cut video. */
export async function openInput(src: VideoSource): Promise<Input> {
  const { ALL_FORMATS, BlobSource, Input, UrlSource } = await import("mediabunny");
  return new Input({ source: src.kind === "file" ? new BlobSource(src.file) : new UrlSource(src.url), formats: ALL_FORMATS });
}
