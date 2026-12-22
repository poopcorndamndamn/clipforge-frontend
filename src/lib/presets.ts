/**
 * Types and pure helpers for "Styles": saved looks (caption style, highlight colour, animation, words per line, emoji,
 * caption position and size, title card, layout) that can be applied to one clip or to every clip of a video.
 * Applying a style never touches a clip's start, end or title.
 *
 * Written by hand against the pro-suite contract (Unit P1: /api/style-presets, /api/clips/{id}/apply-preset,
 * /api/media/{id}/apply-preset); the generated api-types.ts does not have these routes yet.
 */
import { ApiError, errorMessage } from "./api";
import { CAPTION_STYLE_SPECS, HIGHLIGHT_COLORS, type CaptionStyleSpec } from "./captions";
import type { Clip } from "./types";

export const MAX_PRESETS = 30;
export const MAX_NAME = 60;

export const PRESET_LAYOUTS = ["crop", "blur_fit", "stack", "pip"] as const;
export type PresetLayout = (typeof PRESET_LAYOUTS)[number];

export const SUBTITLE_POSITIONS = ["top", "middle", "bottom"] as const;
export type SubtitlePosition = (typeof SUBTITLE_POSITIONS)[number];

/** What a style sets. Every key is optional: only the keys present are applied to a clip. */
export interface PresetSettings {
  caption_style?: string;
  highlight?: string;
  animation?: string;
  /** Words per caption line, 1 to 6. null = the look's own line length (clears a chosen one). */
  chunk?: number | null;
  emoji?: boolean;
  subtitles_enabled?: boolean;
  subtitle_position?: SubtitlePosition;
  /** 24 to 120. */
  subtitle_size?: number;
  title_overlay?: boolean;
  layout?: PresetLayout;
}

export interface BuiltinPreset {
  /** `builtin:<slug>` */
  id: string;
  name: string;
  blurb: string;
  settings: PresetSettings;
}

export interface MyPreset {
  id: string;
  name: string;
  settings: PresetSettings;
  created_at: string | null;
}

export interface PresetList {
  builtin: BuiltinPreset[];
  mine: MyPreset[];
}

/** Body of `POST /style-presets` when saving the look a clip has right now. */
export interface SavePresetRequest {
  name: string;
  from_clip: string;
}

export interface ApplyClipResult {
  /** Plain sentences: what changed on the clip. Empty when it already looked like the style. */
  applied: string[];
  clip: Clip | null;
}

export interface ApplyBulkResult {
  updated: number;
  skipped: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Keeps only the keys this app knows, with valid values. A malformed key is dropped, never guessed. */
export function normalizeSettings(raw: unknown): PresetSettings {
  if (!isRecord(raw)) return {};
  const out: PresetSettings = {};
  if (isStr(raw.caption_style)) out.caption_style = raw.caption_style;
  if (isStr(raw.highlight)) out.highlight = raw.highlight;
  if (isStr(raw.animation)) out.animation = raw.animation;
  if (raw.chunk === null) out.chunk = null;
  else if (isNum(raw.chunk)) out.chunk = Math.min(6, Math.max(1, Math.round(raw.chunk)));
  if (typeof raw.emoji === "boolean") out.emoji = raw.emoji;
  if (typeof raw.subtitles_enabled === "boolean") out.subtitles_enabled = raw.subtitles_enabled;
  if (typeof raw.subtitle_position === "string" && (SUBTITLE_POSITIONS as readonly string[]).includes(raw.subtitle_position)) out.subtitle_position = raw.subtitle_position as SubtitlePosition;
  if (isNum(raw.subtitle_size)) out.subtitle_size = Math.min(120, Math.max(24, Math.round(raw.subtitle_size)));
  if (typeof raw.title_overlay === "boolean") out.title_overlay = raw.title_overlay;
  if (typeof raw.layout === "string" && (PRESET_LAYOUTS as readonly string[]).includes(raw.layout)) out.layout = raw.layout as PresetLayout;
  return out;
}

/** Reads `GET /style-presets`. Entries without an id and a name are dropped. */
export function normalizePresetList(raw: unknown): PresetList {
  const builtinRaw = isRecord(raw) && Array.isArray(raw.builtin) ? raw.builtin : [];
  const mineRaw = isRecord(raw) && Array.isArray(raw.mine) ? raw.mine : [];
  const builtin: BuiltinPreset[] = [];
  for (const e of builtinRaw) {
    if (!isRecord(e) || !isStr(e.id) || !isStr(e.name)) continue;
    builtin.push({ id: e.id, name: e.name, blurb: typeof e.blurb === "string" ? e.blurb : "", settings: normalizeSettings(e.settings) });
  }
  const mine: MyPreset[] = [];
  for (const e of mineRaw) {
    if (!isRecord(e) || !isStr(e.id) || !isStr(e.name)) continue;
    mine.push({ id: e.id, name: e.name, settings: normalizeSettings(e.settings), created_at: typeof e.created_at === "string" ? e.created_at : null });
  }
  return { builtin, mine };
}

/** Reads the answer of `POST /clips/{id}/apply-preset`. */
export function normalizeApplied(raw: unknown): ApplyClipResult {
  const applied = isRecord(raw) && Array.isArray(raw.applied) ? raw.applied.filter((a): a is string => typeof a === "string" && a.length > 0) : [];
  const clip = isRecord(raw) && isRecord(raw.clip) && typeof raw.clip.id === "string" ? (raw.clip as unknown as Clip) : null;
  return { applied, clip };
}

/** Reads the answer of the media and project apply routes; a missing number counts as 0. */
export function normalizeBulk(raw: unknown): ApplyBulkResult {
  const whole = (v: unknown) => (isNum(v) ? Math.max(0, Math.round(v)) : 0);
  return isRecord(raw) ? { updated: whole(raw.updated), skipped: whole(raw.skipped) } : { updated: 0, skipped: 0 };
}

/** "3 clips updated, 1 left as they were" (the figures are always shown, even when 0). */
export function bulkResultMessage(r: ApplyBulkResult): string {
  return `${r.updated} ${r.updated === 1 ? "clip" : "clips"} updated, ${r.skipped} left as they were`;
}

/** Whether applying a style to many clips includes a clip with this status (the server's rule). */
export function bulkReaches(status: string, onlyDrafts: boolean): boolean {
  return status !== "rejected" && (!onlyDrafts || status === "draft");
}

/** The name as it will be saved: trimmed, inner whitespace collapsed, cut to the limit. */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

export type NameProblem = "empty" | "taken" | "limit" | null;

/** Why a name cannot be saved yet (the server still has the last word). */
export function nameProblem(raw: string, mine: readonly Pick<MyPreset, "name">[]): NameProblem {
  if (mine.length >= MAX_PRESETS) return "limit";
  const name = cleanName(raw);
  if (!name) return "empty";
  if (mine.some((p) => p.name === name)) return "taken";
  return null;
}

export function nameProblemMessage(p: NameProblem): string | null {
  if (p === "taken") return "You already have a style with this name.";
  if (p === "limit") return `You can keep ${MAX_PRESETS} styles. Delete one to save another.`;
  return null;
}

export function buildSaveRequest(rawName: string, clipId: string): SavePresetRequest {
  return { name: cleanName(rawName), from_clip: clipId };
}

/** A plain message for the errors the style routes raise; anything else keeps the server's own words. */
export function presetErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "preset_name_taken") return "You already have a style with that name. Pick another one.";
    if (e.code === "preset_limit") return `You can keep ${MAX_PRESETS} styles. Delete one to save another.`;
    if (e.status === 404) return "That style is gone. Reload the list and try again.";
  }
  return errorMessage(e);
}

export const LAYOUT_NAMES: Record<PresetLayout, string> = {
  crop: "Fill the frame",
  blur_fit: "Fit over blur",
  stack: "Stacked",
  pip: "Picture in picture",
};

const POSITION_NAMES: Record<SubtitlePosition, string> = { top: "at the top", middle: "in the middle", bottom: "at the bottom" };
const ANIMATION_NAMES: Record<string, string> = { pop: "Pop in", fade: "Fade in", none: "No animation" };

/** The colour's name for a words list; "auto" is the key-word colouring, not one colour. */
export function highlightName(value: string): string {
  if (value === "auto") return "Auto colour";
  return HIGHLIGHT_COLORS.find((c) => c.value === value)?.label ?? value;
}

/** The hex for a highlight id; null when this build does not know it. */
export function highlightHex(value: string): string | null {
  return HIGHLIGHT_COLORS.find((c) => c.value === value)?.hex ?? null;
}

/** Short plain phrases for what a style sets, in a fixed order. Only the keys it sets are listed. */
export function describeSettings(s: PresetSettings, specs: readonly CaptionStyleSpec[] = CAPTION_STYLE_SPECS): string[] {
  const out: string[] = [];
  if (s.subtitles_enabled === false) out.push("Captions off");
  if (s.caption_style) out.push(`${specs.find((c) => c.id === s.caption_style)?.label ?? s.caption_style} captions`);
  if (s.highlight) out.push(`${highlightName(s.highlight)} highlight`);
  if (s.animation) out.push(ANIMATION_NAMES[s.animation] ?? s.animation);
  if (s.chunk === null) out.push("Default line length");
  else if (s.chunk !== undefined) out.push(`${s.chunk} ${s.chunk === 1 ? "word" : "words"} a line`);
  if (s.emoji !== undefined) out.push(s.emoji ? "Emoji on" : "Emoji off");
  if (s.subtitles_enabled === true) out.push("Captions on");
  if (s.subtitle_position) out.push(`Captions ${POSITION_NAMES[s.subtitle_position]}`);
  if (s.subtitle_size !== undefined) out.push(`Caption size ${s.subtitle_size}`);
  if (s.title_overlay !== undefined) out.push(s.title_overlay ? "Title card on" : "Title card off");
  if (s.layout) out.push(`${LAYOUT_NAMES[s.layout]} layout`);
  return out;
}

/** The parts of a clip that a style can set (a subset of the clip the API returns). */
export type ClipLookFields = Partial<Pick<Clip, "caption_style" | "caption_opts" | "subtitles_enabled" | "subtitle_position" | "subtitle_size" | "title_overlay" | "reframe_mode">>;

const OPT_KEYS = ["highlight", "animation", "chunk", "emoji"] as const;

/**
 * True when the clip already has every setting the style sets. A setting the clip does not state (for example a caption
 * option left at its default) counts as not matching, so this never claims "already applied" when it cannot be sure.
 */
export function clipHasLook(clip: ClipLookFields, s: PresetSettings): boolean {
  let checked = 0;
  const opts: Record<string, unknown> = clip.caption_opts ?? {};
  const same = (have: unknown, want: unknown) => {
    checked += 1;
    return have === want;
  };
  if (s.caption_style !== undefined && !same(clip.caption_style, s.caption_style)) return false;
  for (const k of OPT_KEYS) {
    const want = s[k];
    if (want === undefined) continue;
    // The server stores "no chunk" and "emoji off" as an absent key, so an absent key satisfies those two wishes.
    const have = (want === null || want === false) && (opts[k] === undefined || opts[k] === null) ? want : opts[k];
    if (!same(have, want)) return false;
  }
  if (s.subtitles_enabled !== undefined && !same(clip.subtitles_enabled, s.subtitles_enabled)) return false;
  if (s.subtitle_position !== undefined && !same(clip.subtitle_position, s.subtitle_position)) return false;
  if (s.subtitle_size !== undefined && !same(clip.subtitle_size, s.subtitle_size)) return false;
  if (s.title_overlay !== undefined && !same(clip.title_overlay, s.title_overlay)) return false;
  if (s.layout !== undefined && !same(clip.reframe_mode, s.layout)) return false;
  return checked > 0;
}

/** Black or white, whichever reads better on this colour (WCAG relative luminance). */
export function inkFor(hex: string): "#0A0A0A" | "#FFFFFF" {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#FFFFFF";
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  // 0.179 is where black and white text have the same contrast
  return lum > 0.179 ? "#0A0A0A" : "#FFFFFF";
}

export interface SwatchWord {
  text: string;
  /** Takes the highlight colour (or sits in the box). */
  lit: boolean;
}

/** What the small preview tile on a style card draws: the real caption look from lib/captions.ts, on a sample line. */
export type Swatch =
  | { kind: "off" }
  | {
      kind: "text";
      words: SwatchWord[];
      color: string;
      box: boolean;
      /** Text colour inside the box. */
      ink: string;
      glow: boolean;
      heavy: boolean;
      /** Font size in px for the tile. */
      size: number;
      /** Outline width in px. */
      outline: number;
    };

const SAMPLE = ["this", "is", "the", "part"] as const;

/**
 * The swatch for a style. A style that does not choose a caption look is drawn with the plain one and the colour it sets
 * (white if none). `caption_style` missing and `subtitles_enabled: false` draws no text at all.
 */
export function swatchFor(s: PresetSettings, specs: readonly CaptionStyleSpec[] = CAPTION_STYLE_SPECS): Swatch {
  if (s.subtitles_enabled === false) return { kind: "off" };
  const spec = specs.find((c) => c.id === s.caption_style) ?? specs.find((c) => c.id === "classic") ?? CAPTION_STYLE_SPECS[4];
  const chosen = s.highlight ?? spec.highlight;
  const hex = highlightHex(chosen) ?? (spec.box_color ?? "#FFD60A");
  const color = spec.box && !s.highlight && spec.box_color ? spec.box_color : hex;
  const words = SAMPLE.map<SwatchWord>((w) => ({ text: spec.upper ? w.toUpperCase() : w, lit: false }));
  if (spec.mode === "active" || spec.mode === "keywords") words[1].lit = true;
  if (spec.mode === "keywords") words[3].lit = true;
  if (spec.mode === "sweep") words[0].lit = words[1].lit = true;
  return {
    kind: "text",
    words,
    color,
    box: spec.box,
    ink: inkFor(color),
    glow: spec.glow,
    heavy: spec.weight !== "regular",
    size: Math.round(13 * Math.min(1.5, Math.max(0.8, spec.scale))),
    outline: Math.max(0, Math.round(spec.outline * 1.5 * 10) / 10),
  };
}

/** "12 Dec" for the saved date; empty when the server sent nothing usable. */
export function formatSaved(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
