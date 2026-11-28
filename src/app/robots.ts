import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/security", "/contact", "/terms", "/privacy"], disallow: ["/dashboard", "/projects", "/media", "/editor", "/rights", "/distribution", "/analytics", "/team", "/settings", "/api/", "/invite/"] }],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
