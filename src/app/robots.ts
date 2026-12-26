import type { MetadataRoute } from "next";
import { siteUrl } from "@/components/site/site-url";

export const dynamic = "force-static"; // lets the static (GitHub Pages) build include it

// Everything behind the sign-in, the API, and the one-time token pages. Keep in step with the folders of src/app/(app).
const PRIVATE_PATHS = ["/agents", "/dashboard", "/projects", "/media", "/editor", "/exports", "/planner", "/settings", "/api/", "/reset-password", "/verify-email"];

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: ["/", "/security", "/contact", "/terms", "/privacy"], disallow: PRIVATE_PATHS }],
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
