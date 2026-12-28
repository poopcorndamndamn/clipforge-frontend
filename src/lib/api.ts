/** Thin typed fetch client. All requests are same-origin (/api/* is proxied to FastAPI by Next.js). */

export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const AUTH_PATHS = ["/auth/login", "/auth/register", "/auth/logout", "/auth/google", "/auth/github"];
/** 401 answers that are about the request itself (a provider credential that failed to verify), never about the session. */
const NOT_SESSION_CODES = ["reauth_required", "invalid_provider_token"];

/** The server's code for "you are signed in, but this sensitive step needs a fresh provider sign-in first" (HTTP 401). */
export const REAUTH_REQUIRED = "reauth_required";

/** True when `e` is the "confirm with Google/GitHub again, then retry" answer. It is NOT an expired session: the user stays on the page. */
export function isReauthRequired(e: unknown): boolean {
  return e instanceof ApiError && e.status === 401 && e.code === REAUTH_REQUIRED;
}

/** What to tell a provider-only user whose sign-in is too old to delete the account or set a password. */
export const REAUTH_MESSAGE = "Sign in with Google or GitHub again to confirm it is you, then retry.";

/**
 * Tells the app that the server no longer accepts this session (the session provider clears caches and goes to /login). Sign-in and
 * sign-out calls are exempt: a 401 there is an answer, not an expiry. So is `reauth_required`: the session is fine, the user only
 * has to confirm with their provider and retry.
 */
function notifyUnauthorized(status: number, path: string, method: string, code?: string): void {
  if (status !== 401 || typeof window === "undefined") return;
  if (code && NOT_SESSION_CODES.includes(code)) return;
  if (AUTH_PATHS.includes(path)) return;
  if (path === "/auth/me" && method === "GET") return; // the session provider asks this itself and handles the 401; PATCH /auth/me (settings) must still end the session
  window.dispatchEvent(new Event("cf:unauthorized"));
}

async function parse<T>(res: Response, path: string, method: string): Promise<T> {
  if (res.status === 204) return undefined as T;
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    const err = (body as ApiErrorBody | null)?.error;
    notifyUnauthorized(res.status, path, method, err?.code);
    throw new ApiError(res.status, err?.code ?? "http_error", err?.message ?? `Request failed (${res.status})`, err?.details);
  }
  return body as T;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "network_error", "Can't reach the server. Check your internet connection and try again.");
  }
  return parse<T>(res, path, method);
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? {}),
  del: <T = void>(path: string) => request<T>("DELETE", path),

  /** Multipart upload with progress (fetch cannot report upload progress). */
  upload<T>(path: string, form: FormData, onProgress?: (ratio: number) => void, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) return reject(new ApiError(0, "aborted", "Upload cancelled"));
      const xhr = new XMLHttpRequest();
      const onAbort = () => xhr.abort();
      const finish = () => signal?.removeEventListener("abort", onAbort);
      xhr.open("POST", `/api${path}`);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onerror = () => (finish(), reject(new ApiError(0, "network_error", "Upload failed. Check your connection and try again.")));
      xhr.onabort = () => (finish(), reject(new ApiError(0, "aborted", "Upload cancelled")));
      xhr.onload = () => {
        finish();
        let body: unknown = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = null; // not JSON: reported by status below
        }
        if (xhr.status >= 200 && xhr.status < 300) return resolve(body as T);
        const err = (body as ApiErrorBody | null)?.error;
        notifyUnauthorized(xhr.status, path, "POST", err?.code);
        reject(new ApiError(xhr.status, err?.code ?? "http_error", err?.message ?? `Upload failed (${xhr.status})`, err?.details));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      xhr.send(form);
    });
  },
};

/** The thing asked for does not exist (or is not this account's), so asking again cannot help. */
export const isNotFound = (e: unknown): boolean => e instanceof ApiError && e.status === 404;

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Something went wrong";
}
