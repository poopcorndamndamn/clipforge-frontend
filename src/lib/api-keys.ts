/** Personal API keys for agents, the command line and scripts: types, small pure helpers and the copy-paste setup strings. */

import { ApiError } from "./api";

export type ApiKeyScope = "read" | "write";

/** One row of GET /api/api-keys. The key itself is never in here, only its first characters. */
export type ApiKeyRow = {
  id: string;
  name: string;
  scope: ApiKeyScope;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

/** Response of POST /api/api-keys. `key` is shown exactly once and must never be stored. */
export type ApiKeyCreated = {
  id: string;
  name: string;
  scope: ApiKeyScope;
  prefix: string;
  key: string;
  created_at: string;
};

export const MAX_ACTIVE_KEYS = 10;
export const KEY_NAME_MAX = 60;
export const KEY_PLACEHOLDER = "hlt_your_key_here";
/** Where the files live in the Hilitr repo (the backend repo root). */
export const MCP_SCRIPT = "tools/hilitr/hilitr_mcp.py";
export const CLI_SCRIPT = "tools/hilitr/hilitr.py";

export const SCOPES: { value: ApiKeyScope; label: string; summary: string; detail: string }[] = [
  { value: "read", label: "Read only", summary: "Look, score, download", detail: "Lists projects, videos, clips, scores and exports, and downloads finished files. Cannot change anything." },
  { value: "write", label: "Read and write", summary: "Also find moments and render", detail: "Everything read-only can do, plus finding moments and rendering. The key works on your whole account data, so only give it to tools you trust." },
];

export function scopeLabel(scope: ApiKeyScope): string {
  return SCOPES.find((s) => s.value === scope)?.label ?? scope;
}

/** null when the name is fine, otherwise a plain sentence for the form. */
export function validateKeyName(name: string): string | null {
  const t = name.trim();
  if (!t) return "Give the key a name so you can tell it apart later.";
  if (t.length > KEY_NAME_MAX) return `Keep the name to ${KEY_NAME_MAX} characters or fewer.`;
  return null;
}

export function isRevoked(k: Pick<ApiKeyRow, "revoked_at">): boolean {
  return k.revoked_at !== null;
}

const byNewest = (a: ApiKeyRow, b: ApiKeyRow) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.id.localeCompare(b.id));

/** Active keys first (newest first), revoked keys kept apart so they never count against the limit. */
export function splitKeys(rows: ApiKeyRow[]): { active: ApiKeyRow[]; revoked: ApiKeyRow[] } {
  return { active: rows.filter((k) => !isRevoked(k)).sort(byNewest), revoked: rows.filter(isRevoked).sort(byNewest) };
}

export function slotsLeft(activeCount: number): number {
  return Math.max(0, MAX_ACTIVE_KEYS - activeCount);
}

/** How a key is shown in lists: the stored first characters, then an ellipsis. */
export function maskedKey(prefix: string): string {
  return `${prefix}…`;
}

/** "Never used" or a rough relative time. The server updates it at most once a minute, so it is not exact. */
export function lastUsedLabel(lastUsedAt: string | null, now: number = Date.now()): string {
  if (!lastUsedAt) return "Never used";
  const secs = Math.max(0, (now - new Date(lastUsedAt).getTime()) / 1000);
  if (secs < 90) return "Used just now";
  if (secs < 3600) return `Used ${Math.round(secs / 60)} min ago`;
  if (secs < 86400) return `Used ${Math.round(secs / 3600)} h ago`;
  const days = Math.round(secs / 86400);
  if (days < 60) return `Used ${days} ${days === 1 ? "day" : "days"} ago`;
  return `Used on ${new Date(lastUsedAt).toISOString().slice(0, 10)}`;
}

/** Turn an API failure into one sentence for the create form. */
export function createErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "key_limit") return `You already have ${MAX_ACTIVE_KEYS} active keys. Revoke one you no longer use, then try again.`;
    if (e.code === "session_required") return "Sign in again to manage keys.";
    return e.message;
  }
  return e instanceof Error ? e.message : "Could not create the key";
}

/* ---------------------------------------------------------------- copy-paste strings */

/** One line for Claude Code. `key` defaults to a placeholder; the one-time reveal passes the real key. */
export function claudeAddCommand(key: string = KEY_PLACEHOLDER): string {
  return `claude mcp add hilitr --env HILITR_API_KEY=${key} -- python /full/path/to/${MCP_SCRIPT}`;
}

/** The JSON shape Claude Desktop, Cursor and most other MCP clients read. */
export function mcpConfigJson(key: string = KEY_PLACEHOLDER): string {
  return JSON.stringify({ mcpServers: { hilitr: { command: "python", args: [`/full/path/to/${MCP_SCRIPT}`], env: { HILITR_API_KEY: key } } } }, null, 2);
}

export function cliExample(): string {
  return [
    `python ${CLI_SCRIPT} login`,
    `python ${CLI_SCRIPT} projects`,
    `python ${CLI_SCRIPT} media <project-id>`,
    `python ${CLI_SCRIPT} find-moments <media-id> --goal "when they talk about saving money"`,
    `python ${CLI_SCRIPT} score <clip-id> --text`,
    `python ${CLI_SCRIPT} export <clip-id> --preset vertical_1080 --wait`,
    `python ${CLI_SCRIPT} download <export-id> --out ./clips`,
  ].join("\n");
}

export function envBash(key: string = KEY_PLACEHOLDER): string {
  return `export HILITR_API_KEY=${key}`;
}

export function envPowerShell(key: string = KEY_PLACEHOLDER): string {
  return `$env:HILITR_API_KEY = "${key}"`;
}

/** `origin` is the site the page is served from, e.g. https://example.com (empty before the page has mounted). */
export function apiBase(origin: string): string {
  return origin ? `${origin.replace(/\/+$/, "")}/api` : "/api";
}

export function curlExample(origin: string): string {
  const base = apiBase(origin);
  return [`curl -H "X-API-Key: $HILITR_API_KEY" ${base}/projects`, `curl -H "Authorization: Bearer $HILITR_API_KEY" ${base}/projects`].join("\n");
}

export function apiUrlEnv(origin: string): string {
  return `HILITR_API_URL=${apiBase(origin)}`;
}
