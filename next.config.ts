import type { NextConfig } from "next";
import { buildCsp } from "./src/lib/csp";

// The browser only ever talks to this Next.js origin. /api/* is proxied to FastAPI, so the httpOnly session
// cookie is same-origin (no CORS, no tokens in JavaScript) and <video> tags can stream rights-gated media.
// In production, put a reverse proxy (see deploy/Caddyfile) in front that routes /api/* straight to the API.
/**
 * Where /api/* is proxied to. A production build without a real https address would ship a site whose every API call fails with an
 * unexplained proxy error, so it stops with a message instead. Set ALLOW_NO_BACKEND=1 for builds that are not deployed (a laptop, CI),
 * and for a deployment where a reverse proxy in front already routes /api/* (the rewrite is then only a fallback).
 * Deployed builds are strict: Vercel production and preview, and any other production build. Only a plain development build
 * (or ALLOW_NO_BACKEND=1) may fall back to the local API address.
 */
type Env = Record<string, string | undefined>;

function isDeployedBuild(env: Env): boolean {
  return env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview" || (!env.VERCEL_ENV && env.NODE_ENV === "production");
}

/**
 * The privacy and terms pages name the operator and give a contact address. A deployed build without them would publish legal
 * pages with no responsible party, so it stops. Only ALLOW_NO_LEGAL_IDENTITY=1 (a local or CI build that is never deployed) skips it:
 * ALLOW_NO_BACKEND=1 is about the API address and does not.
 */
export function assertLegalIdentity(env: Env): void {
  if (!isDeployedBuild(env) || env.ALLOW_NO_LEGAL_IDENTITY === "1") return;
  const missing = ["NEXT_PUBLIC_COMPANY_NAME", "NEXT_PUBLIC_CONTACT_EMAIL"].filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`${missing.join(" and ")} must be set for a deployed build: the privacy policy and terms name the operator and a contact address. (Set ALLOW_NO_LEGAL_IDENTITY=1 only for a build that will not be deployed.)`);
}

export function resolveBackendUrl(env: Env): string {
  const url = env.BACKEND_URL?.trim();
  const production = isDeployedBuild(env);
  if (!production || env.ALLOW_NO_BACKEND === "1") return url || "http://127.0.0.1:8000";
  if (!url) throw new Error("BACKEND_URL is not set. A production build needs the https address of the API, for example BACKEND_URL=https://api.example.com. (Set ALLOW_NO_BACKEND=1 only for a build that will not be deployed.)");
  if (!/^https:\/\/[^/\s]+/i.test(url)) throw new Error(`BACKEND_URL must start with https:// in a production build (got "${url}"). Set ALLOW_NO_BACKEND=1 only for a build that will not be deployed.`);
  return url.replace(/\/+$/, "");
}

assertLegalIdentity(process.env);
const BACKEND_URL = resolveBackendUrl(process.env);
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
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400" },
          { key: "Content-Security-Policy", value: buildCsp() },
        ],
      },
      // Pages get their policy with a fresh nonce from src/proxy.ts. The proxy skips /api and /vendor, so those two get the same
      // policy here, without a nonce.
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: buildCsp() }] },
    ];
  },
};

export default config;
