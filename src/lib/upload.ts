/**
 * Resumable chunked uploader for large source videos.
 *
 *  - Sends the file in server-advertised chunks (default 5 MB), each with a SHA-256 so corruption is caught and retried.
 *  - The SERVER is the source of truth for the resume offset: after a dropped connection, a reload, or a 409, we ask it
 *    how many bytes it really has and continue from there.
 *  - Transient failures (network, 5xx, 429) retry with exponential backoff and pause while the browser is offline.
 *  - The upload id is remembered in localStorage per (user, project, file), so re-selecting the same file after a
 *    reload resumes instead of restarting.
 */
import { api, ApiError, REAUTH_REQUIRED } from "./api";
import type { Asset } from "./types";

export type UploadMeta = {
  title: string;
  description?: string;
  tags?: string[];
};

export type UploadProgress = { received: number; total: number; bytesPerSecond: number; etaSeconds: number | null; phase: "uploading" | "finalising" | "resuming"; retry?: { attempt: number; reason: string } };

type UploadSession = { id: string; chunk_size: number; received_bytes: number; size_bytes: number; status: string };

const MAX_CHUNK_BYTES = 64 * 1024 * 1024;
const UPLOAD_KEY_PREFIX = "cf:upload:";
/** How many times in a row the server may report "wrong offset" without the offset moving before we give up. */
const MAX_RESYNCS_WITHOUT_PROGRESS = 5;
/** Total offset_mismatch answers one upload may get, progress or not (two replicas disagreeing would otherwise ping-pong forever). */
const MAX_TOTAL_RESYNCS = 50;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new ApiError(0, "aborted", "Upload cancelled"));
    const onAbort = () => (clearTimeout(t), reject(new ApiError(0, "aborted", "Upload cancelled")));
    const t = setTimeout(() => (signal?.removeEventListener("abort", onAbort), resolve()), ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const badServer = (what: string) => new ApiError(502, "bad_server_response", `The server sent an unexpected upload reply (${what}). Try again in a moment.`);

const isByteCount = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

function waitOnline(signal?: AbortSignal): Promise<void> {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve(); // pause only when the browser says it is offline
  return new Promise((resolve, reject) => {
    const on = () => (cleanup(), resolve());
    const abort = () => (cleanup(), reject(new ApiError(0, "aborted", "Upload cancelled")));
    const cleanup = () => {
      window.removeEventListener("online", on);
      signal?.removeEventListener("abort", abort);
    };
    window.addEventListener("online", on);
    signal?.addEventListener("abort", abort);
  });
}

async function sha256Hex(buf: ArrayBuffer): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const d = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/** Tunable for tests; production keeps the default backoff. */
export const uploadConfig = { baseDelayMs: 800 };

export const uploadKey = (userId: string, projectId: string, f: File) => `${UPLOAD_KEY_PREFIX}${userId}:${projectId}:${f.name}:${f.size}:${f.lastModified}`;

function remembered(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, id: string | null): void {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    return; // storage unavailable: resume across reloads simply won't work
  }
}

export type UnfinishedUpload = { projectId: string; filename: string; received: number; total: number };

/**
 * This user's uploads that stopped part way (a reload, a closed tab, a lost connection) and that the server still holds, so the
 * page can say which file to choose again. Ids the server no longer knows are forgotten.
 */
export async function unfinishedUploads(userId: string): Promise<UnfinishedUpload[]> {
  const prefix = `${UPLOAD_KEY_PREFIX}${userId}:`;
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) keys.push(k);
    }
  } catch {
    return [];
  }
  const found: UnfinishedUpload[] = [];
  for (const key of keys) {
    const id = remembered(key);
    // the rest of the key is project:name:size:lastModified, and the name may itself contain colons
    const parts = key.slice(prefix.length).split(":");
    if (!id || parts.length < 4) continue;
    try {
      const s = await api.get<UploadSession>(`/uploads/${id}`);
      if (s.status === "uploading") found.push({ projectId: parts[0]!, filename: parts.slice(1, -2).join(":"), received: s.received_bytes, total: s.size_bytes });
      else remember(key, null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) remember(key, null); // otherwise offline or a hiccup: keep it
    }
  }
  return found;
}

/** Forgets every remembered upload id (all users). Called on sign-out and account deletion so file names do not linger in this browser. */
export function clearRememberedUploads(): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(UPLOAD_KEY_PREFIX)) stale.push(k);
    }
    for (const k of stale) localStorage.removeItem(k);
  } catch {
    return; // storage unavailable: nothing was remembered
  }
}

const isTransient = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500 || e.status === 408 || e.status === 429 || e.code === "network_error");

async function withRetry<T>(fn: () => Promise<T>, opts: { signal?: AbortSignal; onRetry?: (attempt: number, reason: string) => void; max?: number }): Promise<T> {
  const max = opts.max ?? 10;
  for (let attempt = 1; ; attempt++) {
    await waitOnline(opts.signal);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === "aborted") throw e;
      const corrupt = e instanceof ApiError && e.code === "chunk_corrupt";
      if ((!isTransient(e) && !corrupt) || attempt >= max) throw e;
      opts.onRetry?.(attempt, e instanceof Error ? e.message : "error");
      await sleep(Math.min(30_000, uploadConfig.baseDelayMs * 2 ** (attempt - 1)) + Math.random() * (uploadConfig.baseDelayMs / 2), opts.signal);
    }
  }
}

async function putChunk(id: string, offset: number, data: ArrayBuffer, digest: string | null, signal?: AbortSignal): Promise<UploadSession> {
  let res: Response;
  try {
    res = await fetch(`/api/uploads/${id}/chunk?offset=${offset}`, {
      method: "PUT",
      body: data,
      credentials: "same-origin",
      signal,
      headers: { "Content-Type": "application/octet-stream", ...(digest ? { "X-Chunk-SHA256": digest } : {}) },
    });
  } catch {
    if (signal?.aborted) throw new ApiError(0, "aborted", "Upload cancelled");
    throw new ApiError(0, "network_error", "Connection lost");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body?.error;
    if (res.status === 401 && err?.code !== REAUTH_REQUIRED && err?.code !== "invalid_provider_token") window.dispatchEvent(new Event("cf:unauthorized"));
    throw new ApiError(res.status, err?.code ?? "http_error", err?.message ?? `Upload failed (${res.status})`, err?.details);
  }
  return body as UploadSession;
}

export async function resumableUpload(opts: {
  userId: string;
  projectId: string;
  file: File;
  meta: UploadMeta;
  signal?: AbortSignal;
  onProgress?: (p: UploadProgress) => void;
}): Promise<Asset> {
  const { userId, projectId, file, meta, signal } = opts;
  const key = uploadKey(userId, projectId, file);
  let session: UploadSession | null = null;

  // 1. resume an earlier upload of this exact file, if the server still has it
  const prior = remembered(key);
  if (prior) {
    try {
      const s = await api.get<UploadSession>(`/uploads/${prior}`);
      if (s.status === "uploading" && s.size_bytes === file.size) session = s;
    } catch {
      remember(key, null);
    }
  }
  // 2. otherwise start a new session
  if (!session) {
    session = await api.post<UploadSession>(`/projects/${projectId}/uploads`, {
      filename: file.name,
      size_bytes: file.size,
      title: meta.title,
      description: meta.description ?? "",
      tags: meta.tags ?? [],
    });
    remember(key, session.id);
  }
  const id = session.id;
  const chunk = session.chunk_size;
  if (typeof id !== "string" || id === "") throw badServer("no upload id");
  if (!Number.isSafeInteger(chunk) || chunk <= 0 || chunk > MAX_CHUNK_BYTES) throw badServer("bad chunk size");
  if (!isByteCount(session.received_bytes) || session.received_bytes > file.size) throw badServer("bad offset");
  let offset = session.received_bytes;
  const started = Date.now();
  const startOffset = offset;
  let retry: UploadProgress["retry"];
  const emit = (phase: UploadProgress["phase"]) => {
    const elapsed = Math.max(1, (Date.now() - started) / 1000);
    const bps = (offset - startOffset) / elapsed;
    opts.onProgress?.({ received: offset, total: file.size, bytesPerSecond: bps, etaSeconds: bps > 0 ? (file.size - offset) / bps : null, phase, retry });
  };
  emit(startOffset > 0 ? "resuming" : "uploading");

  // 3. send chunks
  let resyncs = 0;
  let totalResyncs = 0;
  let highest = offset; // the furthest offset the server has ever confirmed
  while (offset < file.size) {
    const sentAt = offset;
    const data = await file.slice(sentAt, Math.min(sentAt + chunk, file.size)).arrayBuffer();
    const digest = await sha256Hex(data);
    try {
      const s = await withRetry(() => putChunk(id, sentAt, data, digest, signal), {
        signal,
        onRetry: (attempt, reason) => {
          retry = { attempt, reason };
          emit("uploading");
        },
      });
      retry = undefined;
      // A good reply moves the offset forward and never past the end of the file. Anything else is a broken server or proxy:
      // stop instead of sending the same chunk forever.
      if (!isByteCount(s?.received_bytes) || s.received_bytes <= sentAt || s.received_bytes > file.size) throw badServer("no progress");
      offset = s.received_bytes;
      resyncs = 0;
      if (offset > highest) {
        highest = offset;
        totalResyncs = 0;
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === "offset_mismatch") {
        // the server already has more (or fewer) bytes than we thought: resync to its offset
        const have = (e.details as { received_bytes?: unknown } | undefined)?.received_bytes;
        if (!isByteCount(have) || have > file.size) throw e;
        resyncs = have === sentAt ? resyncs + 1 : 0;
        // Genuine progress (the server stored more than ever before, only the reply was lost) earns a fresh allowance.
        if (have > highest) {
          highest = have;
          totalResyncs = 0;
        }
        totalResyncs++;
        // A server that alternates between two offsets never repeats the same one, so the total is capped as well.
        if (resyncs > MAX_RESYNCS_WITHOUT_PROGRESS || totalResyncs > MAX_TOTAL_RESYNCS) throw badServer("offset stuck");
        offset = have;
        await sleep(Math.min(5_000, uploadConfig.baseDelayMs * 2 ** Math.max(0, resyncs - 1)), signal);
      } else {
        throw e;
      }
    }
    emit("uploading");
  }

  // 4. finalise (server verifies size, probes the video, enforces duration limit, checksums, stores)
  emit("finalising");
  const asset = await withRetry(() => api.post<Asset>(`/uploads/${id}/complete`), { signal, max: 6 });
  remember(key, null);
  return asset;
}

export async function abortRemembered(userId: string, projectId: string, file: File) {
  const key = uploadKey(userId, projectId, file);
  const id = remembered(key);
  remember(key, null);
  if (id) await api.del(`/uploads/${id}`).catch(() => undefined);
}

/** Best-effort duration read from the file's own metadata, so we can warn before sending gigabytes. */
export function probeDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (d: number | null) => (URL.revokeObjectURL(url), v.remove(), resolve(d));
    const timer = setTimeout(() => done(null), 8000);
    v.preload = "metadata";
    v.onloadedmetadata = () => (clearTimeout(timer), done(isFinite(v.duration) ? v.duration : null));
    v.onerror = () => (clearTimeout(timer), done(null));
    v.src = url;
  });
}
