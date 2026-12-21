/**
 * Types and pure helpers for "Variations": many draft versions of one clip, each different in caption look, zoom, hook
 * line, crop or accent colour. Hilitr only creates the drafts; the user opens one and exports it when they want it.
 *
 * Written by hand against the pro-suite contract (POST/GET /api/clips/{id}/variants); the generated api-types.ts does
 * not have these routes yet.
 */
import type { Clip } from "./types";

export const MAX_VARIANTS = 12;

export const ALL_VARY = ["caption", "zoom", "hook", "crop", "color"] as const;
export type VaryKey = (typeof ALL_VARY)[number];

export const VARY_OPTIONS: { key: VaryKey; label: string; hint: string }[] = [
  { key: "caption", label: "Caption look", hint: "Another style and highlight colour" },
  { key: "zoom", label: "Zoom", hint: "A little closer or wider" },
  { key: "hook", label: "Hook line", hint: "A different opening line on screen" },
  { key: "crop", label: "Crop", hint: "Shifts where the 9:16 window sits" },
  { key: "color", label: "Accent colour", hint: "A different brand accent" },
];

/** A draft clip made from the source. `variant_of` is the source clip's id once the API is regenerated. */
export type VariantClip = Pick<Clip, "id" | "title"> & Partial<Omit<Clip, "id" | "title">> & { variant_of?: string | null };

export interface VariantItem {
  clip: VariantClip;
  /** Plain sentences: what is different from the source. */
  changes: string[];
  /** 0 to 100, how far from the source and its siblings; null when the server did not say. */
  uniqueness: number | null;
}

export interface VariantBatch {
  variants: VariantItem[];
  /** 0 to 100 across the batch; null when unknown. */
  batchUniqueness: number | null;
}

export interface VariantRequest {
  count: number;
  vary: VaryKey[];
}

/** How many more variations the source clip can take. */
export function remainingSlots(existing: number): number {
  return Math.max(0, MAX_VARIANTS - Math.max(0, Math.floor(existing)));
}

/** The stepper value: a whole number from 1 up to what is left; 0 when nothing is left. */
export function clampCount(n: number, remaining: number): number {
  if (remaining <= 0) return 0;
  const whole = Number.isFinite(n) ? Math.round(n) : 1;
  return Math.min(Math.min(MAX_VARIANTS, remaining), Math.max(1, whole));
}

/** Turn one kind on or off, in the canonical order. The last one stays on: a variation must change something. */
export function toggleVary(current: readonly VaryKey[], key: VaryKey): VaryKey[] {
  const has = current.includes(key);
  if (has && current.length === 1) return [...current];
  const next = has ? current.filter((k) => k !== key) : [...current, key];
  return ALL_VARY.filter((k) => next.includes(k));
}

export function buildRequest(count: number, vary: readonly VaryKey[]): VariantRequest {
  const chosen = ALL_VARY.filter((k) => vary.includes(k));
  return { count: Math.min(MAX_VARIANTS, Math.max(1, Math.round(Number.isFinite(count) ? count : 1))), vary: chosen.length ? chosen : [...ALL_VARY] };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function toItem(raw: unknown): VariantItem | null {
  if (!isRecord(raw)) return null;
  // either { clip, changes, uniqueness } (the create response) or a bare clip
  const clip = isRecord(raw.clip) ? raw.clip : typeof raw.id === "string" ? raw : null;
  if (!clip || typeof clip.id !== "string" || !clip.id) return null;
  const changes = Array.isArray(raw.changes) ? raw.changes.filter((c): c is string => typeof c === "string") : [];
  const u = typeof raw.uniqueness === "number" && Number.isFinite(raw.uniqueness) ? Math.min(100, Math.max(0, raw.uniqueness)) : null;
  return { clip: { ...(clip as object), id: clip.id, title: typeof clip.title === "string" ? clip.title : "Untitled variation" } as VariantClip, changes, uniqueness: u };
}

/**
 * Reads either shape the variants routes may answer with: `{ variants: [...], batch_uniqueness }` or a bare list.
 * Unusable entries are dropped; when the batch figure is missing it is the mean of the scored variants.
 */
export function normalizeVariants(raw: unknown): VariantBatch {
  const list = Array.isArray(raw) ? raw : isRecord(raw) && Array.isArray(raw.variants) ? raw.variants : [];
  const variants = list.map(toItem).filter((v): v is VariantItem => v !== null);
  const said = isRecord(raw) && typeof raw.batch_uniqueness === "number" && Number.isFinite(raw.batch_uniqueness) ? Math.min(100, Math.max(0, raw.batch_uniqueness)) : null;
  const scored = variants.filter((v) => v.uniqueness !== null);
  const mean = scored.length ? Math.round(scored.reduce((a, v) => a + (v.uniqueness ?? 0), 0) / scored.length) : null;
  return { variants, batchUniqueness: said ?? mean };
}

/** Existing variants followed by new ones; a clip that appears twice keeps the newer entry in its original place. */
export function mergeVariants(existing: VariantItem[], created: VariantItem[]): VariantItem[] {
  const out = existing.map((e) => created.find((c) => c.clip.id === e.clip.id) ?? e);
  for (const c of created) if (!out.some((o) => o.clip.id === c.clip.id)) out.push(c);
  return out;
}

export type UniquenessTone = "good" | "ok" | "low" | "none";

/** A word for the score, so the meter never depends on colour alone. */
export function uniquenessBand(u: number | null): { tone: UniquenessTone; label: string } {
  if (u === null) return { tone: "none", label: "Not scored" };
  if (u >= 70) return { tone: "good", label: "Very different" };
  if (u >= 40) return { tone: "ok", label: "Different" };
  return { tone: "low", label: "Close to the original" };
}

/** The line under the stepper. */
export function limitMessage(existing: number): string {
  const left = remainingSlots(existing);
  if (left === 0) return `Limit reached: one clip can have ${MAX_VARIANTS} variations. Open one of them to keep working.`;
  if (existing === 0) return `Up to ${MAX_VARIANTS} variations of one clip.`;
  return `${left} more can be made (${MAX_VARIANTS} is the limit for one clip).`;
}
