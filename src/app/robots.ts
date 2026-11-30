import type { MetadataRoute } from "next";

export const dynamic = "force-static"; // lets the static (GitHub Pages) build include it

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/security", "/contact", "/terms", "/privacy"], disallow: ["/dashboard", "/projects", "/media", "/editor", "/exports", "/settings", "/api/"] }],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
