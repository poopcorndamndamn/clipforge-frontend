import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Pages that only make sense signed in. Without a session cookie the visitor is sent to the sign-in page before any of the
// page is even rendered. This is a courtesy and a first gate only: the API checks the session itself on every single request,
// so a forged or expired cookie opens an empty shell and no data.
const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || "cf_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = request.nextUrl.clone();
  const wanted = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(wanted)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/agents/:path*", "/dashboard/:path*", "/editor/:path*", "/exports/:path*", "/media/:path*", "/planner/:path*", "/projects/:path*", "/settings/:path*"],
};
