import type { NextConfig } from "next";

// The browser only ever talks to this Next.js origin. /api/* is proxied to FastAPI, so the httpOnly session
// cookie is same-origin (no CORS, no tokens in JavaScript) and <video> tags can stream rights-gated media.
// In production, put a reverse proxy (see deploy/Caddyfile) in front that routes /api/* straight to the API.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
const isProd = process.env.NODE_ENV === "production";

// If media is served from S3 via presigned URLs, list that origin (space separated) so the browser may load it.
// MEDIA_ORIGINS must be set as a Vercel project environment variable (Project -> Settings -> Environment Variables),
// not only in the backend's own .env.production: the two are separate deployments, and this value only ever reaches
// the browser from here. Getting this wrong doesn't error loudly -- a CSP connect-src block on a fetch() that gets
// redirected to S3 (storage.py's S3Storage.serve() returns a 307 to a presigned URL) throws a plain
// "TypeError: Failed to fetch" in application code, with the real reason visible only as a console CSP violation,
// never in the error itself. STANDARD_S3 below is a same-region-agnostic fallback for default AWS S3 endpoints
// (bucket.s3.amazonaws.com / bucket.s3.<region>.amazonaws.com) so this still works if MEDIA_ORIGINS is ever left
// unset; it does not cover a custom domain, CloudFront, or a non-AWS S3-compatible provider (R2, MinIO, ...), which
// still need their real origin added to MEDIA_ORIGINS.
const MEDIA_ORIGINS = (process.env.MEDIA_ORIGINS ?? "").trim();
const STANDARD_S3 = "https://*.s3.amazonaws.com https://*.s3.*.amazonaws.com";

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

const csp = [
  "default-src 'self'",
  // Next.js inlines small bootstrap scripts; dev mode also needs eval for fast refresh.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: ${GOOGLE_SIGNIN_SCRIPT}${isProd ? "" : " 'unsafe-eval'"}`,
  `frame-src ${GOOGLE_SIGNIN_FRAME}`,
  "worker-src 'self' blob:",
  `style-src 'self' 'unsafe-inline' ${GOOGLE_SIGNIN_STYLE}`,
  `img-src 'self' data: blob: ${STANDARD_S3} ${MEDIA_ORIGINS}`.trim(),
  `media-src 'self' blob: ${STANDARD_S3} ${MEDIA_ORIGINS}`.trim(),
  `connect-src 'self' blob: ${LOCAL_HELPER} ${MODEL_HOSTS} ${GOOGLE_SIGNIN_FRAME} ${STANDARD_S3} ${MEDIA_ORIGINS}${isProd ? "" : " ws: wss:"}`.trim(),
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR || ".next", // lets a test build run beside a running dev server without touching its files
  poweredByHeader: false,
  productionBrowserSourceMaps: false, // never publish the original source next to the compiled files
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          // allow-popups: the Google sign-in window must be able to hand its result back; everything else stays isolated
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
        ],
      },
      {
        // The on-device speech engine (about 27 MB of WebAssembly) is started by several workers at once: let the browser
        // keep it so only the first worker downloads it. One day keeps upgrades from being stuck behind a stale copy.
        source: "/vendor/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
    ];
  },
};

export default config;
