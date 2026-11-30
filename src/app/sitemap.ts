import type { MetadataRoute } from "next";

export const dynamic = "force-static"; // lets the static (GitHub Pages) build include it

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/security", "/contact", "/terms", "/privacy", "/login", "/register"].map((p) => ({ url: `${BASE}${p}`, changeFrequency: "monthly", priority: p === "" ? 1 : 0.6 }));
}
