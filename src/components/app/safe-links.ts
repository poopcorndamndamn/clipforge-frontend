import { safeNext } from "@/lib/safe-next";

/** A link the server sent for an in-app page. Returns the path when it is a plain path on this site, otherwise null. */
export function internalPath(value: unknown): string | null {
  const path = safeNext(value, "");
  return path === "" ? null : path;
}

/** A link the server sent for another website (for example a platform's upload page). Only https: addresses are accepted. */
export function externalHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return null;
  return url.href;
}
