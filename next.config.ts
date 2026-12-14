import type { NextConfig } from "next";

// The browser only ever talks to this Next.js origin. /api/* is proxied to FastAPI, so the httpOnly session
// cookie is same-origin (no CORS, no tokens in JavaScript) and <video> tags can stream rights-gated media.
// In production, put a reverse proxy (see deploy/Caddyfile) in front that routes /api/* straight to the API.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
const isProd = process.env.NODE_ENV === "production";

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
          // Content-Security-Policy is NOT set here: it needs a fresh nonce on every request (see middleware.ts /
          // src/lib/csp.ts), which this static headers() config has no way to generate.
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          // allow-popups: the Google sign-in window must be able to hand its result back; everything else stays isolated
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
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
