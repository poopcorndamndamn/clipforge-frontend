import type { MetadataRoute } from "next";
import { CHAPTERS, USE_CASES } from "@/components/site/product/pages";
import { siteUrl } from "@/components/site/site-url";

export const dynamic = "force-static"; // lets the static (GitHub Pages) build include it

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  if (!base) return []; // no public address configured: an empty sitemap beats one that points at localhost
  const product = [...CHAPTERS, ...USE_CASES].map((c) => c.href);
  return ["", ...product, "/use-cases", "/security", "/contact", "/terms", "/privacy", "/login", "/register"].map((p) => ({
    url: `${base}${p}`,
    changeFrequency: "monthly",
    priority: p === "" ? 1 : product.includes(p) ? 0.8 : 0.6,
  }));
}
