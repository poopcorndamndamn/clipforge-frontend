import { describe, expect, it } from "vitest";
import { siteUrl } from "./site-url";

describe("siteUrl", () => {
  it("uses NEXT_PUBLIC_SITE_URL and drops a trailing slash", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://hilitr.example/" }, true)).toBe("https://hilitr.example");
  });

  it("falls back to the Vercel production domain and adds https", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "hilitr.vercel.app" }, true)).toBe("https://hilitr.vercel.app");
  });

  it("prefers NEXT_PUBLIC_SITE_URL over the Vercel domain", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://www.hilitr.example", VERCEL_PROJECT_PRODUCTION_URL: "hilitr.vercel.app" }, true)).toBe("https://www.hilitr.example");
  });

  it("never returns localhost in a production build", () => {
    expect(siteUrl({}, true)).toBeNull();
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }, true)).toBeNull();
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3100" }, true)).toBeNull();
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000", VERCEL_PROJECT_PRODUCTION_URL: "hilitr.vercel.app" }, true)).toBe("https://hilitr.vercel.app");
  });

  it("ignores values that are not web addresses", () => {
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "javascript:alert(1)" }, true)).toBeNull();
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "   " }, true)).toBeNull();
  });

  it("falls back to localhost only outside production", () => {
    expect(siteUrl({}, false)).toBe("http://localhost:3000");
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3100" }, false)).toBe("http://localhost:3100");
  });

  it("decides from NODE_ENV when the mode is not given", () => {
    expect(siteUrl({ NODE_ENV: "production" })).toBeNull();
    expect(siteUrl({ NODE_ENV: "development" })).toBe("http://localhost:3000");
  });
});
