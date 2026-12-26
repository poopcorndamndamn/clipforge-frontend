import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

const privateFolders = readdirSync(path.join(__dirname, "(app)"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith("[") && !d.name.startsWith("_"))
  .map((d) => d.name);

function productionEnv(env: Record<string, string>) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", env.NEXT_PUBLIC_SITE_URL ?? "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", env.VERCEL_PROJECT_PRODUCTION_URL ?? "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("robots.txt", () => {
  it("disallows every private route and the one-time token pages", () => {
    productionEnv({ NEXT_PUBLIC_SITE_URL: "https://hilitr.example" });
    const rules = robots().rules;
    const rule = Array.isArray(rules) ? rules[0]! : rules;
    const disallow = ([] as string[]).concat(rule.disallow ?? []);
    for (const folder of privateFolders) expect(disallow, folder).toContain(`/${folder}`);
    expect(disallow).toEqual(expect.arrayContaining(["/api/", "/reset-password", "/verify-email"]));
  });

  it("points at the configured sitemap and never at localhost in production", () => {
    productionEnv({ NEXT_PUBLIC_SITE_URL: "https://hilitr.example" });
    expect(robots().sitemap).toBe("https://hilitr.example/sitemap.xml");
    productionEnv({});
    expect(robots().sitemap).toBeUndefined();
  });
});

describe("sitemap.xml", () => {
  it("lists absolute public URLs on the configured site and no private page", () => {
    productionEnv({ VERCEL_PROJECT_PRODUCTION_URL: "hilitr.vercel.app" });
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://hilitr.vercel.app");
    expect(urls).toContain("https://hilitr.vercel.app/privacy");
    for (const url of urls) {
      expect(url).not.toMatch(/localhost|127\.0\.0\.1/);
      for (const folder of privateFolders) expect(url).not.toContain(`/${folder}`);
    }
  });

  it("is empty rather than wrong when a production build has no public address", () => {
    productionEnv({});
    expect(sitemap()).toEqual([]);
  });
});
