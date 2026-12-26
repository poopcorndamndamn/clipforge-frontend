// Builds the Content-Security-Policy. src/proxy.ts calls it with a fresh nonce for every page; next.config.ts calls it without one
// for /api and /vendor. The proxy cannot compute a hash itself at no cost, so the intro script's hash is a literal here;
// src/lib/csp.test.ts recomputes it from intro-seen-script.ts and fails the moment the two stop matching.
const isProd = process.env.NODE_ENV === "production";

// Belt-and-suspenders for the root layout's one hand-written inline script (see intro-seen-script.ts): it already
// carries the request's nonce (see layout.tsx), but its content is also static, so it's allow-listed by exact hash
// too. Note this does NOT make the app statically prerenderable -- layout.tsx has to call next/headers() to learn
// the nonce so Next can stamp it onto its own generated inline scripts (hydration/RSC payload), and that alone
// forces every page under it into dynamic rendering, independently of this hash.
const INTRO_SEEN_HASH = "'sha256-JVn1Mf1wnTUb0vqD8yMN92YLJP+lipQTYbQvgTy1TC8='";

// If media is served from S3 via presigned URLs, list that origin (space separated) so the browser may load it.
// The API serves stored media by redirecting to a short-lived signed link in the private media bucket, and the browser checks the security
// header against where a redirect ends up. Without these addresses, loading an intro, outro, music or photo fails with "Failed to fetch".
// Only our own bucket is listed (both names S3 answers to); set MEDIA_ORIGINS to use a different one.
const DEFAULT_MEDIA_ORIGINS = "https://clipforge-media-255958090680.s3.amazonaws.com https://clipforge-media-255958090680.s3.ap-southeast-2.amazonaws.com";
const MEDIA_ORIGINS = (process.env.MEDIA_ORIGINS ?? "").trim() || (process.env.NODE_ENV === "production" ? DEFAULT_MEDIA_ORIGINS : "");

// On-device AI: the speech model weights are the only thing fetched from outside (Hugging Face, then cached by the
// browser). Code and WebAssembly are served from /vendor on this origin. 'wasm-unsafe-eval' lets the browser compile
// that WebAssembly; blob: covers the module blobs and workers the runtime creates.
const MODEL_HOSTS = "https://huggingface.co https://*.huggingface.co https://*.hf.co";

// "Continue with Google" (Google Identity Services): the button script, its frame and its style sheet. Only these exact paths.
const GOOGLE_SIGNIN_SCRIPT = "https://accounts.google.com/gsi/client";
const GOOGLE_SIGNIN_FRAME = "https://accounts.google.com/gsi/";
const GOOGLE_SIGNIN_STYLE = "https://accounts.google.com/gsi/style";

// The Hilitr helper that runs on the visitor's own computer (deploy/laptop/local_bridge.py). It downloads a YouTube link and
// the page reads the video straight from this one local address, so nothing is uploaded. Only this exact address and port.
const LOCAL_HELPER = "http://127.0.0.1:47831";

export function buildCsp(nonce?: string): string {
  const nonceSource = nonce ? ` 'nonce-${nonce}'` : "";
  return [
    "default-src 'self'",
    // A per-request nonce replaces 'unsafe-inline': only script tags carrying this exact value run (whatever inline
    // bootstrap/hydration scripts Next.js itself emits — it reads the nonce back out of this header and applies it
    // to those automatically). An attacker who manages to inject a <script> tag (reflected/stored XSS, a compromised
    // dependency, ...) has no way to guess a value that changes on every request, so it never executes.
    // 'strict-dynamic' is deliberately left out: it would make browsers ignore the host-based entries below
    // (Google Sign-In) unless that script's own loading chain is also nonce-trusted, which it is not.
    `script-src 'self'${nonceSource} ${INTRO_SEEN_HASH} 'wasm-unsafe-eval' blob: ${GOOGLE_SIGNIN_SCRIPT}${isProd ? "" : " 'unsafe-eval'"}`,
    `frame-src ${GOOGLE_SIGNIN_FRAME}`,
    "worker-src 'self' blob:",
    // style-src keeps 'unsafe-inline': a CSP nonce only covers <style> elements, never the style="" HTML attribute,
    // and this codebase uses React's inline `style={{...}}` prop throughout the timeline/editor UI (dynamic
    // positions, widths, chart bars). There is no nonce-based way to lock this down without rewriting that code.
    `style-src 'self' 'unsafe-inline' ${GOOGLE_SIGNIN_STYLE}`,
    `img-src 'self' data: blob: ${MEDIA_ORIGINS}`.trim(),
    `media-src 'self' blob: ${MEDIA_ORIGINS}`.trim(),
    `connect-src 'self' blob: ${LOCAL_HELPER} ${MODEL_HOSTS} ${GOOGLE_SIGNIN_FRAME} ${MEDIA_ORIGINS}${isProd ? "" : " ws: wss:"}`.trim(),
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
