import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "@/lib/csp";

// Pages that only make sense signed in. Without a session cookie the visitor is sent to the sign-in page before any of the
// page is even rendered. This is a courtesy and a first gate only: the API checks the session itself on every single request,
// so a forged or expired cookie opens an empty shell and no data.
//
// Every top-level folder of src/app/(app) must be listed here. src/proxy.test.ts walks that folder and fails when a route is
// missing, so a new private page cannot ship unprotected. An unknown URL still gets the 404 page, not the sign-in page.
export const PROTECTED_PREFIXES = ["/agents", "/dashboard", "/editor", "/exports", "/media", "/planner", "/projects", "/settings"];

// The cookie name is the one the API sets. The API reads it from COOKIE_NAME; SESSION_COOKIE_NAME is kept as an older alias.
// It is read per request so the value is whatever the running server was started with.
function sessionCookieName(): string {
  return process.env.COOKIE_NAME || process.env.SESSION_COOKIE_NAME || "cf_session";
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function proxy(request: NextRequest) {
  if (isProtectedPath(request.nextUrl.pathname) && !request.cookies.has(sessionCookieName())) {
    const url = request.nextUrl.clone();
    const wanted = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(wanted)}`;
    return NextResponse.redirect(url);
  }

  // A fresh nonce per request. Next reads it from the request's CSP header for its own inline scripts; the root layout reads
  // x-nonce for ours. The cost: every page is rendered per request instead of being prerendered.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Every page. Not /api (rewritten to the backend; it renders no scripts), static assets or /vendor, so none of them needs a nonce.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|vendor/).*)"],
};
