import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { buildCsp } from "@/lib/csp";

// Pages that only make sense signed in. Without a session cookie the visitor is sent to the sign-in page before any of the
// page is even rendered. This is a courtesy and a first gate only: the API checks the session itself on every single request,
// so a forged or expired cookie opens an empty shell and no data.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || "cf_session";
const PROTECTED_PREFIXES = ["/dashboard", "/editor", "/exports", "/media", "/planner", "/projects", "/settings"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function proxy(request: NextRequest) {
  if (isProtectedPath(request.nextUrl.pathname) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    const wanted = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(wanted)}`;
    return NextResponse.redirect(url);
  }

  // A fresh nonce per request, threaded two ways: into the CSP response header (as 'nonce-<value>' in script-src)
  // and into an x-nonce request header. The root layout reads the latter via next/headers() and both stamps it on
  // its own inline script AND, by doing that dynamic read, gets Next.js to apply the same value to the inline
  // bootstrap/hydration scripts Next generates itself -- without that read, Next has no way to learn the nonce and
  // those scripts render with none at all, so a strict CSP blocks them (confirmed by hand). The unavoidable cost:
  // every page under that layout is forced into dynamic (non-prerendered) rendering.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  return response;
}

export const config = {
  // Every page and API route, but not static assets or files with an extension (images, fonts, vendor/*): those are
  // immutable/cacheable and never render a <script>, so they don't need a nonce or this per-request header.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|vendor/).*)"],
};
