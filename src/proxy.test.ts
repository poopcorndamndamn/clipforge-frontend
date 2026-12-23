import { readdirSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

const ORIGIN = "http://localhost:3000";
const APP_DIR = path.join(__dirname, "app");

/** Top-level folders of a route group, ignoring dynamic and private segments. */
function routeFolders(group: string): string[] {
  return readdirSync(path.join(APP_DIR, group), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("[") && !d.name.startsWith("_"))
    .map((d) => d.name);
}

function matches(pathname: string): boolean {
  return unstable_doesMiddlewareMatch({ config, url: `${ORIGIN}${pathname}` });
}

function request(pathname: string, cookie?: string): NextRequest {
  return new NextRequest(`${ORIGIN}${pathname}`, cookie ? { headers: { cookie } } : undefined);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("proxy redirect", () => {
  it("sends a visitor without a session cookie to /login and remembers the page", () => {
    const res = proxy(request("/dashboard"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("next")).toBe("/dashboard");
  });

  it("encodes the wanted path and its query so it cannot add parameters of its own", () => {
    const res = proxy(request("/projects?a=1&next=/evil#frag"));
    const location = new URL(res.headers.get("location")!);
    expect(location.search).toBe("?next=%2Fprojects%3Fa%3D1%26next%3D%2Fevil");
    expect([...location.searchParams.keys()]).toEqual(["next"]);
    expect(location.searchParams.get("next")).toBe("/projects?a=1&next=/evil");
  });

  it("keeps a nested path and a trailing slash in ?next=", () => {
    const nested = new URL(proxy(request("/editor/abc-123/")).headers.get("location")!);
    expect(nested.searchParams.get("next")).toBe("/editor/abc-123/");
  });

  it("lets a request with the session cookie through untouched", () => {
    const res = proxy(request("/dashboard", "cf_session=abc"));
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("ignores an empty cookie jar and cookies with other names", () => {
    expect(proxy(request("/settings", "theme=dark; other=1")).status).toBe(307);
  });
});

describe("proxy cookie name", () => {
  it("defaults to cf_session, the API default", () => {
    vi.stubEnv("COOKIE_NAME", "");
    vi.stubEnv("SESSION_COOKIE_NAME", "");
    expect(proxy(request("/dashboard", "cf_session=1")).status).toBe(200);
  });

  it("follows COOKIE_NAME, the variable the API reads", () => {
    vi.stubEnv("COOKIE_NAME", "__Host-hilitr");
    vi.stubEnv("SESSION_COOKIE_NAME", "");
    expect(proxy(request("/dashboard", "__Host-hilitr=1")).status).toBe(200);
    expect(proxy(request("/dashboard", "cf_session=1")).status).toBe(307);
  });

  it("falls back to SESSION_COOKIE_NAME when COOKIE_NAME is not set", () => {
    vi.stubEnv("COOKIE_NAME", "");
    vi.stubEnv("SESSION_COOKIE_NAME", "legacy_cookie");
    expect(proxy(request("/dashboard", "legacy_cookie=1")).status).toBe(200);
  });

  it("prefers COOKIE_NAME when both are set", () => {
    vi.stubEnv("COOKIE_NAME", "primary");
    vi.stubEnv("SESSION_COOKIE_NAME", "legacy_cookie");
    expect(proxy(request("/dashboard", "legacy_cookie=1")).status).toBe(307);
    expect(proxy(request("/dashboard", "primary=1")).status).toBe(200);
  });
});

describe("proxy matcher", () => {
  const privateFolders = routeFolders("(app)");

  it("finds the private routes it is supposed to guard", () => {
    expect(privateFolders.length).toBeGreaterThanOrEqual(7);
  });

  it.each(privateFolders)("guards /%s, everything below it and the trailing-slash form", (folder) => {
    for (const p of [`/${folder}`, `/${folder}/`, `/${folder}/some-id`, `/${folder}/some-id/`, `/${folder}/a/b/c`]) {
      expect(matches(p), p).toBe(true);
      expect(proxy(request(p)).status, p).toBe(307);
    }
  });

  it("guards the _next/data URL of a private page and leaves that of a public page alone", () => {
    // Next maps /_next/data/<build>/<page>.json to the page it belongs to before it checks the matcher.
    expect(matches("/_next/data/build/dashboard.json")).toBe(true);
    expect(matches("/_next/data/build/editor/abc.json")).toBe(true);
    expect(matches("/_next/data/build/login.json")).toBe(false);
  });
  it("lists nothing that is not a private route", () => {
    const listed = (config.matcher as string[]).map((m) => m.replace(/^\//, "").replace(/\/:path\*$/, ""));
    expect([...listed].sort()).toEqual([...privateFolders].sort());
  });

  const publicFolders = [...routeFolders("(site)"), ...routeFolders("(auth)")];

  it("found the public routes to check", () => {
    expect(publicFolders).toEqual(expect.arrayContaining(["login", "register", "privacy", "terms"]));
  });

  it.each(publicFolders)("never redirects the public page /%s", (folder) => {
    expect(matches(`/${folder}`)).toBe(false);
    expect(matches(`/${folder}/`)).toBe(false);
  });

  it("leaves the home page, the API, Next internals and static files alone", () => {
    for (const p of ["/", "/api/auth/me", "/_next/static/chunks/app.js", "/favicon.ico", "/robots.txt", "/sitemap.xml", "/vendor/ort.wasm", "/not-a-page"]) {
      expect(matches(p), p).toBe(false);
    }
  });

  it("does not treat a look-alike prefix as a private page", () => {
    expect(matches("/dashboards")).toBe(false);
    expect(matches("/media-kit")).toBe(false);
  });
});
