import { api } from "@/lib/api";
import type { Asset, ImportResult } from "@/lib/types";

/**
 * Recognises a pasted YouTube or Google Drive link. This only decides whether to offer an import: the server validates the
 * link again (host allowlist, shape, address check) and is the real gate.
 */

export type LinkKind = "youtube" | "drive";

export interface DetectedLink {
  kind: LinkKind;
  label: string;
  url: string;
}

const YT_HOSTS = ["youtube.com", "youtu.be", "youtube-nocookie.com"];
const DRIVE_HOSTS = ["drive.google.com", "docs.google.com", "drive.usercontent.google.com"];

const onHost = (host: string, list: string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));

/** Returns the link if `text` is exactly one YouTube or Google Drive link, else null. */
export function detectImportLink(text: string): DetectedLink | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 2000 || /\s/.test(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (onHost(host, YT_HOSTS)) {
    const isVideo = host === "youtu.be" ? url.pathname.length > 1 : url.searchParams.has("v") || /^\/(shorts|embed|live)\/[\w-]{11}/.test(url.pathname);
    return isVideo ? { kind: "youtube", label: "YouTube", url: url.toString() } : null;
  }
  if (onHost(host, DRIVE_HOSTS)) {
    const isFile = /\/d\/[\w-]{25,}/.test(url.pathname) || (/\/(uc|open|download)$/.test(url.pathname) && /^[\w-]{25,}$/.test(url.searchParams.get("id") ?? ""));
    return isFile ? { kind: "drive", label: "Google Drive", url: url.toString() } : null;
  }
  return null;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The plain form `https://www.youtube.com/watch?v=<id>` of any YouTube video link (watch, youtu.be, shorts, embed, live), or null.
 * The helper on the user's computer accepts only this exact form, and a playlist or time stamp in the link is dropped on purpose.
 */
export function canonicalYoutubeUrl(link: string): string | null {
  const found = detectImportLink(link);
  if (found?.kind !== "youtube") return null;
  const url = new URL(found.url);
  const id =
    url.hostname.toLowerCase() === "youtu.be"
      ? (url.pathname.split("/")[1] ?? "")
      : (url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1] ?? "");
  return VIDEO_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** The server names a link import "Importing from YouTube…" (or Google Drive) until the file has arrived. */
const PLACEHOLDER_TITLE = /^Importing from (.+?)…$/;
/** What that name becomes when the import fails. */
const FAILED_TITLE = /^Import from .+ failed$/;

/** True for a name the server made up, which is not worth carrying over to another attempt. */
export function isPlaceholderTitle(title: string): boolean {
  return PLACEHOLDER_TITLE.test(title) || FAILED_TITLE.test(title);
}

/** The title to show for a video: a failed link import keeps its placeholder name, so say that the import failed instead. */
export function assetTitle(asset: Pick<Asset, "title" | "status" | "pipeline_state">): string {
  const step = (asset.pipeline_state as Record<string, { status?: string } | undefined> | undefined)?.import;
  return asset.status === "failed" && step?.status === "failed" ? asset.title.replace(PLACEHOLDER_TITLE, "Import from $1 failed") : asset.title;
}

/** True when the keyboard focus is somewhere the user types text, where a paste must be left alone. */
export function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

/** Ask the server to download the video behind the link into `projectId`. Throws with a plain-language message. */
export function startLinkImport(url: string, projectId: string): Promise<ImportResult> {
  return api.post<ImportResult>(`/projects/${projectId}/imports`, { url });
}
