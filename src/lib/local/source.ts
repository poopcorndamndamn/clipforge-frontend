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

/**
 * Runs one request against the store. Reads and best-effort writes swallow every failure (undefined). With `strict`, a failure
 * AFTER the database opened is thrown, so a wipe that did not happen cannot look like one that did. A database that cannot be
 * opened at all (private window) holds nothing to wipe, so that is not a failure.
 */
async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>, opts: { strict?: boolean } = {}): Promise<T | undefined> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const open = db;
    open.onversionchange = () => open.close();
    return await new Promise<T>((resolve, reject) => {
      const tx = open.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      // A write is only durable once its transaction completes, not when the request succeeds.
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error("IndexedDB request failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  } catch (e) {
    // Private windows and some embedded browsers block IndexedDB: the file simply is not remembered across visits.
    if (opts.strict && db) throw e instanceof Error ? e : new Error("Could not remove the saved videos from this browser.");
    return undefined;
  } finally {
    db?.close();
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

/**
 * Keeps a copy of a video that exists nowhere else on this computer (one the helper just downloaded from YouTube) inside the
 * browser's own storage, so clip previews and renders still work after a reload. Returns false when the browser refuses
 * (private window, storage full): the video then lives only in this tab, as before. A video the user picked from their own
 * disk is never copied: they still have the original.
 */
export async function keepCopy(assetId: string, file: File): Promise<boolean> {
  memory.set(assetId, file);
  try {
    await navigator.storage?.persist?.(); // asks the browser not to evict it when disk space runs low; a "no" is fine
    const stored = await idb("readwrite", (s) => s.put(file, assetId));
    return stored !== undefined;
  } catch {
    return false;
  }
}

/** True when the value read back from the store is a stored video (not a file handle). */
function isStoredFile(v: unknown): v is File {
  return typeof Blob !== "undefined" && v instanceof Blob && typeof (v as File).name === "string";
}

export function rememberFile(assetId: string, file: File): void {
  memory.set(assetId, file);
}

/** The file for a local asset if this device still has it. May ask the browser for read permission (needs a click). */
export async function recallFile(assetId: string, opts: { allowPrompt: boolean }): Promise<File | null> {
  const mem = memory.get(assetId);
  if (mem) return mem;
  const stored = (await idb<unknown>("readonly", (s) => s.get(assetId))) ?? null;
  if (isStoredFile(stored)) {
    memory.set(assetId, stored);
    return stored;
  }
  const handle = (stored as PermissionedHandle | null) ?? null;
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

/** Drops one remembered video (the in-memory File and the stored copy). Call it when the asset is deleted. */
export async function forgetSource(assetId: string): Promise<void> {
  memory.delete(assetId);
  await idb("readwrite", (s) => s.delete(assetId), { strict: true });
}

/** Drops every remembered video for every asset on this device. Call it on sign-out and when an account is deleted. Rejects if the stored copies could not be removed. */
export async function forgetAllLocalSources(): Promise<void> {
  memory.clear();
  await idb("readwrite", (s) => s.clear(), { strict: true });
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
