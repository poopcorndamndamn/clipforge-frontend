/**
 * The public address of the website, used for the sitemap, robots.txt and the page metadata (canonical and share-image links).
 *
 * Order: NEXT_PUBLIC_SITE_URL, then VERCEL_PROJECT_PRODUCTION_URL (Vercel sets it to the production domain without a scheme).
 * A production build never gets a localhost address: when nothing usable is set it gets no address at all, and the sitemap is
 * left empty instead of listing pages that point at someone's own machine. Development falls back to http://localhost:3000.
 */
type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

function parse(raw: string | undefined): URL | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

export function siteUrl(env: Env = process.env, production: boolean = env.NODE_ENV === "production"): string | null {
  const candidates = [parse(env.NEXT_PUBLIC_SITE_URL), parse(env.VERCEL_PROJECT_PRODUCTION_URL)];
  for (const url of candidates) {
    if (!url) continue;
    if (production && LOCAL_HOSTS.has(url.hostname)) continue;
    return url.origin + url.pathname.replace(/\/+$/, "");
  }
  return production ? null : "http://localhost:3000";
}
