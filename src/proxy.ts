import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Pages that only make sense signed in. Without a session cookie the visitor is sent to the sign-in page before any of the
// page is even rendered. This is a courtesy and a first gate only: the API checks the session itself on every single request,
// so a forged or expired cookie opens an empty shell and no data.
//
// The cookie name is the one the API sets. The API reads it from COOKIE_NAME; SESSION_COOKIE_NAME is kept as an older alias.
// It is read per request so the value is whatever the running server was started with.
function sessionCookieName(): string {
  return process.env.COOKIE_NAME || process.env.SESSION_COOKIE_NAME || "cf_session";
}

export function proxy(request: NextRequest) {
  if (request.cookies.has(sessionCookieName())) return NextResponse.next();
  const url = request.nextUrl.clone();
  const wanted = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(wanted)}`;
  return NextResponse.redirect(url);
}

// Every top-level folder of src/app/(app) must be listed here (Next only reads a literal matcher). src/proxy.test.ts walks
// that folder and fails when a route is missing, so a new private page cannot ship unprotected. The public pages stay out
// of this list on purpose: an unknown URL for a signed-out visitor still gets the 404 page, not the sign-in page.
export const config = {
  matcher: ["/agents/:path*", "/dashboard/:path*", "/editor/:path*", "/exports/:path*", "/media/:path*", "/planner/:path*", "/projects/:path*", "/settings/:path*"],
};
