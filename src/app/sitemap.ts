import type { MetadataRoute } from "next";
import { CHAPTERS, USE_CASES } from "@/components/site/product/pages";

export const dynamic = "force-static"; // lets the static (GitHub Pages) build include it

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  const product = [...CHAPTERS, ...USE_CASES].map((c) => c.href);
  return ["", ...product, "/use-cases", "/security", "/contact", "/terms", "/privacy", "/login", "/register"].map((p) => ({
    url: `${BASE}${p}`,
    changeFrequency: "monthly",
    priority: p === "" ? 1 : product.includes(p) ? 0.8 : 0.6,
  }));
}
