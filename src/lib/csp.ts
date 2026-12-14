// Builds the Content-Security-Policy string for one request. Kept in one place so next.config.ts's build-time code
// and middleware.ts's per-request code can't drift apart; middleware.ts is the only caller, since only it has the
// per-request nonce. middleware.ts runs on the Edge runtime, which has no `node:crypto`, so this hash is a literal
// rather than computed here — src/lib/csp.test.ts recomputes it from intro-seen-script.ts with Node's crypto and
// fails the moment the two stop matching.
const isProd = process.env.NODE_ENV === "production";

// Belt-and-suspenders for the root layout's one hand-written inline script (see intro-seen-script.ts): it already
// carries the request's nonce (see layout.tsx), but its content is also static, so it's allow-listed by exact hash
// too. Note this does NOT make the app statically prerenderable -- layout.tsx has to call next/headers() to learn
// the nonce so Next can stamp it onto its own generated inline scripts (hydration/RSC payload), and that alone
// forces every page under it into dynamic rendering, independently of this hash.
const INTRO_SEEN_HASH = "'sha256-KSfvHyY5kfSIdin93SxF/1QFiUG/4mfBupbGVErlBTY='";

// If media is served from S3 via presigned URLs, list that origin (space separated) so the browser may load it.
const MEDIA_ORIGINS = (process.env.MEDIA_ORIGINS ?? "").trim();

// On-device AI: the speech model weights are the only thing fetched from outside (Hugging Face, then cached by the
// browser). Code and WebAssembly are served from /vendor on this origin. 'wasm-unsafe-eval' lets the browser compile
// that WebAssembly; blob: covers the module blobs and workers the runtime creates.
const MODEL_HOSTS = "https://huggingface.co https://*.huggingface.co https://*.hf.co";

// "Continue with Google" (Google Identity Services): the button script, its frame and its style sheet. Only these exact paths.
const GOOGLE_SIGNIN_SCRIPT = "https://accounts.google.com/gsi/client";
const GOOGLE_SIGNIN_FRAME = "https://accounts.google.com/gsi/";
const GOOGLE_SIGNIN_STYLE = "https://accounts.google.com/gsi/style";

// The CLIPFORGE helper that runs on the visitor's own computer (deploy/laptop/local_bridge.py). It downloads a YouTube link and
// the page reads the video straight from this one local address, so nothing is uploaded. Only this exact address and port.
const LOCAL_HELPER = "http://127.0.0.1:47831";

export function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    // A per-request nonce replaces 'unsafe-inline': only script tags carrying this exact value run (whatever inline
    // bootstrap/hydration scripts Next.js itself emits — it reads the nonce back out of this header and applies it
    // to those automatically). An attacker who manages to inject a <script> tag (reflected/stored XSS, a compromised
    // dependency, ...) has no way to guess a value that changes on every request, so it never executes.
    // 'strict-dynamic' is deliberately left out: it would make browsers ignore the host-based entries below
    // (Google Sign-In) unless that script's own loading chain is also nonce-trusted, which it is not.
    `script-src 'self' 'nonce-${nonce}' ${INTRO_SEEN_HASH} 'wasm-unsafe-eval' blob: ${GOOGLE_SIGNIN_SCRIPT}${isProd ? "" : " 'unsafe-eval'"}`,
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
