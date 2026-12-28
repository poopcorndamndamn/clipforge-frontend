/**
 * Talks to the Hilitr helper that runs on THIS computer (deploy/laptop/local_bridge.py in the backend repo).
 *
 * The helper downloads a YouTube link on the user's own connection and this page reads the finished video from it over the
 * loopback address, then processes it like a file picked from disk ("On this device"). Nothing is uploaded to a server, so an
 * import costs one download instead of download + upload + download again, and it needs no account secret: anyone can run the
 * helper for themselves. When the helper is not running (or the browser refuses to talk to a local address, as Safari does),
 * `helperAvailable()` says so and the caller uses the server queue instead.
 */

export const HELPER_URL = "http://127.0.0.1:47831";

/** The installer, served by this site. */
export const HELPER_DOWNLOAD_URL = "/downloads/hilitr-youtube-helper.zip";

export class HelperError extends Error {
  constructor(
    message: string,
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "HelperError";
  }
}

export interface HelperDownload {
  file: File;
  title: string;
  durationS: number | null;
}

interface DownloadStatus {
  id: string;
  status: "queued" | "reading" | "downloading" | "ready" | "failed" | "cancelled";
  progress: number;
  message: string;
  title: string;
  duration_s: number | null;
  size_bytes: number;
  filename: string;
  error: string;
}

/** The helper's installer is Windows only, so phones, Macs and Linux are never offered it. */
export function canInstallHelper(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /Windows NT/.test(userAgent);
}

let lastCheck: { at: number; ok: boolean } | null = null;

/**
 * Whether a /hello answer really looks like the Hilitr helper: the exact app id, a whole-number protocol version, and the fields
 * the helper always sends. The helper has no secret to prove who it is (anyone can run it), so this is a sanity check against
 * another program that happens to listen on the same port, not authentication.
 */
export function isHelperHello(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  return b.app === "clipforge-helper" && typeof b.version === "number" && Number.isInteger(b.version) && b.version >= 1 && (b.busy === undefined || typeof b.busy === "boolean");
}

/** Drops the remembered answer, so the next `helperAvailable()` or download asks the helper again. */
export function forgetHelperCheck(): void {
  lastCheck = null;
}

/** True when the helper runs on this computer and this page may use it. The answer is remembered for a few seconds. */
export async function helperAvailable(opts: { fresh?: boolean } = {}): Promise<boolean> {
  if (!opts.fresh && lastCheck && Date.now() - lastCheck.at < 5000) return lastCheck.ok;
  let ok = false;
  try {
    // Chrome asks once for permission to reach a local address; the long timeout leaves time to answer, a refused connection is instant.
    const res = await fetch(`${HELPER_URL}/hello`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    // No origin header check: the browser only lets this page read the answer if the helper allowed this site's origin (CORS),
    // and it never exposes Access-Control-Allow-Origin to scripts. The shape check is what remains.
    ok = res.ok && isHelperHello(await res.json());
  } catch {
    ok = false; // not running, permission declined, or the browser blocks local addresses: the server queue is used instead
  }
  lastCheck = { at: Date.now(), ok };
  return ok;
}

/**
 * Calls `onChange` with whether this browser refuses to let the page reach programs on this computer, now and whenever that
 * setting changes. A refused page gets the same "no answer" as a missing helper, so the two have to be told apart here.
 * Returns a function that stops watching.
 */
export function watchLocalAccess(onChange: (blocked: boolean) => void): () => void {
  let stopped = false;
  let permission: PermissionStatus | null = null;
  const report = () => {
    if (!stopped && permission) onChange(permission.state === "denied");
  };
  void (async () => {
    // Newer Chromium browsers use the first name, older ones the second; other browsers know neither and block nothing.
    for (const name of ["loopback-network", "local-network-access"]) {
      try {
        const found = await navigator.permissions.query({ name: name as PermissionName });
        if (stopped) return;
        permission = found;
        permission.addEventListener("change", report);
        report();
        return;
      } catch {
        continue; // this browser does not know the permission by this name
      }
    }
  })();
  return () => {
    stopped = true;
    permission?.removeEventListener("change", report);
  };
}

const cancelled = () => new DOMException("Cancelled", "AbortError");

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${HELPER_URL}${path}`, { cache: "no-store", ...init });
  } catch (cause) {
    if (init.signal?.aborted) throw cancelled();
    lastCheck = null; // the next check must ask again instead of trusting an old "yes"
    throw new HelperError("The helper on this computer stopped answering. Check that its window is still open.", "unreachable", { cause });
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as ({ error?: { code?: string; message?: string } } & Record<string, unknown>) | null;
  if (!res.ok) throw new HelperError(body?.error?.message ?? `The helper answered ${res.status}.`, body?.error?.code ?? `http_${res.status}`);
  return body as T;
}

/** Pieces of this size are handed to the browser's own blob storage (which can spill to disk) so memory stays small for huge videos. */
const FLUSH_BYTES = 64 * 1024 * 1024;

/**
 * Reads a response body into a Blob by streaming it. `Response.blob()` is deliberately not used: Chrome fails it with "Failed to
 * fetch" for a local-address response of more than about 10 MB (found with a real 30 MB download), while streaming is reliable.
 */
async function readToBlob(res: Response, type: string, signal?: AbortSignal): Promise<Blob> {
  if (!res.body) return res.blob(); // a browser without streaming bodies has no better way
  const reader = res.body.getReader();
  const pieces: Blob[] = [];
  let parts: Uint8Array<ArrayBuffer>[] = [];
  let held = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value as Uint8Array<ArrayBuffer>);
      held += value.length;
      if (held >= FLUSH_BYTES) {
        pieces.push(new Blob(parts));
        parts = [];
        held = 0;
      }
    }
  } catch (cause) {
    if (signal?.aborted) throw cancelled();
    throw new HelperError("Reading the finished video from the helper failed. Try again.", "read_failed", { cause });
  }
  if (parts.length) pieces.push(new Blob(parts));
  return new Blob(pieces, { type });
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(cancelled());
    const onAbort = () => (clearTimeout(timer), reject(cancelled()));
    const timer = setTimeout(() => (signal?.removeEventListener("abort", onAbort), resolve()), ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

/**
 * Asks the helper to download `url` (a plain `https://www.youtube.com/watch?v=…` link) and returns the finished video as a File.
 * Progress is reported while it downloads. Aborting the signal stops the helper and deletes the half-made file.
 */
export async function downloadWithHelper(url: string, opts: { signal?: AbortSignal; onProgress?: (fraction: number, message: string) => void } = {}): Promise<HelperDownload> {
  const { signal, onProgress } = opts;
  // Nothing (not even the link the user pasted) goes to whatever listens on the port until it has answered like the helper.
  if (!(await helperAvailable())) throw new HelperError("The helper on this computer is not running, or this site is not allowed to use it. Start it and try again.", "unreachable");
  const started = await json<DownloadStatus>(await call("/downloads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }), signal }));
  const id = started.id;
  const stop = () => void fetch(`${HELPER_URL}/downloads/${id}`, { method: "DELETE" }).catch((e) => console.warn("Could not tell the helper to stop:", e));
  try {
    let status = started;
    while (status.status !== "ready") {
      if (signal?.aborted) throw cancelled();
      await sleep(400, signal);
      status = await json<DownloadStatus>(await call(`/downloads/${id}`, { signal }));
      onProgress?.(status.progress, status.message);
      if (status.status === "failed") throw new HelperError(status.error || "The download failed.", "failed");
      if (status.status === "cancelled") throw cancelled();
    }
    // The helper keeps the finished file for a week, so it can be picked again after a page reload. Reading it is a local copy.
    const res = await call(`/downloads/${id}/file`, { signal });
    if (!res.ok) throw new HelperError("The helper could not hand over the finished video.", `http_${res.status}`);
    const type = res.headers?.get("content-type") || "video/mp4";
    if (/^text\/|json|html/i.test(type)) throw new HelperError("The helper sent something that is not a video.", "not_a_video");
    const blob = await readToBlob(res, type, signal);
    return { file: new File([blob], status.filename || "YouTube video.mp4", { type: blob.type || "video/mp4" }), title: status.title, durationS: status.duration_s };
  } catch (e) {
    if (signal?.aborted || (e instanceof DOMException && e.name === "AbortError")) stop();
    throw e;
  }
}
