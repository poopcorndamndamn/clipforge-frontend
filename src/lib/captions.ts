/** Caption lines as the server lays them out (see backend services/captionstyle.py). Every screen draws these, so previews and renders agree. */

export interface CaptionWord {
  t: string;
  s: number;
  e: number;
  /** Fixed colour (key-word styles). */
  c?: string;
  emoji?: boolean;
}

export interface CaptionLine {
  start: number;
  end: number;
  /** none: plain; active: the spoken word takes `hl`; keywords: words with `c` take their colour; sweep: the colour fills across the line as it is spoken. */
  mode: "none" | "active" | "keywords" | "sweep";
  glow: boolean;
  anim: "none" | "pop" | "fade";
  hl: string;
  scale: number;
  /** Boxed look: the colour of the box behind the spoken word; null or absent for every other look. */
  box?: string | null;
  /** Text colour inside that box (black or white, whichever reads better on it). */
  box_ink?: string | null;
  /** Multiplier on the base outline width. */
  outline?: number;
  /** "regular" is drawn light (Minimal); anything else heavy. */
  weight?: "heavy" | "regular";
  words: CaptionWord[];
}

/** One caption look, as `GET /api/caption-styles` describes it (the local table below is the offline fallback). */
export interface CaptionStyleSpec {
  id: string;
  label: string;
  /** One line for the picker: what the look does. */
  hint: string;
  upper: boolean;
  /** Words per line; 0 keeps the whole phrase. */
  chunk: number;
  mode: CaptionLine["mode"];
  highlight: string;
  scale: number;
  glow: boolean;
  /** The spoken word sits in a coloured box. */
  box: boolean;
  box_color: string | null;
  /** Multiplier on the base outline width. */
  outline: number;
  weight: "heavy" | "regular";
}

export const CAPTION_STYLES = [
  { value: "viral", label: "Viral", hint: "2-3 words, ALL CAPS, one key word in colour" },
  { value: "neon", label: "Neon", hint: "Like Viral, with a glowing key word" },
  { value: "pop", label: "Pop", hint: "Each word turns yellow as it is spoken" },
  { value: "bold", label: "Bold", hint: "BIG CAPITALS, orange word highlight" },
  { value: "classic", label: "Classic", hint: "Plain white text" },
  { value: "boxed", label: "Boxed", hint: "Each word sits in a colour box as it is spoken" },
  { value: "karaoke", label: "Karaoke", hint: "The whole line shows and the colour fills across as you speak" },
  { value: "minimal", label: "Minimal", hint: "Small, clean text as spoken, no animation" },
] as const;

const NO_BOX = { box: false, box_color: null, outline: 1, weight: "heavy" } as const;

/** The same looks with the layout numbers the server uses (services/captionstyle.py STYLES), so the app works offline. */
export const CAPTION_STYLE_SPECS: CaptionStyleSpec[] = [
  { id: "viral", label: "Viral", hint: CAPTION_STYLES[0].hint, upper: true, chunk: 3, mode: "keywords", highlight: "auto", scale: 1.5, glow: false, ...NO_BOX, outline: 1.5 },
  { id: "neon", label: "Neon", hint: CAPTION_STYLES[1].hint, upper: true, chunk: 3, mode: "keywords", highlight: "green", scale: 1.5, glow: true, ...NO_BOX, outline: 1.5 },
  { id: "pop", label: "Pop", hint: CAPTION_STYLES[2].hint, upper: false, chunk: 0, mode: "active", highlight: "yellow", scale: 1, glow: false, ...NO_BOX },
  { id: "bold", label: "Bold", hint: CAPTION_STYLES[3].hint, upper: true, chunk: 0, mode: "active", highlight: "orange", scale: 1.25, glow: false, ...NO_BOX },
  { id: "classic", label: "Classic", hint: CAPTION_STYLES[4].hint, upper: false, chunk: 0, mode: "none", highlight: "white", scale: 1, glow: false, ...NO_BOX },
  { id: "boxed", label: "Boxed", hint: CAPTION_STYLES[5].hint, upper: true, chunk: 3, mode: "active", highlight: "yellow", scale: 1.2, glow: false, box: true, box_color: "#FFD60A", outline: 1, weight: "heavy" },
  { id: "karaoke", label: "Karaoke", hint: CAPTION_STYLES[6].hint, upper: false, chunk: 0, mode: "sweep", highlight: "cyan", scale: 1, glow: false, ...NO_BOX },
  { id: "minimal", label: "Minimal", hint: CAPTION_STYLES[7].hint, upper: false, chunk: 0, mode: "none", highlight: "white", scale: 0.8, glow: false, ...NO_BOX, outline: 0.5, weight: "regular" },
];

const MODES: readonly string[] = ["none", "active", "keywords", "sweep"];

/** Plain-words hint for a look this build has no hand-written hint for, written from its fields. */
export function describeStyle(s: Pick<CaptionStyleSpec, "upper" | "chunk" | "mode" | "glow" | "box" | "scale">): string {
  const parts: string[] = [];
  if (s.scale < 0.9) parts.push("Small, quiet text");
  else parts.push(s.upper ? "BIG CAPITALS" : "Plain text");
  if (s.chunk > 0) parts.push(`${s.chunk} words at a time`);
  if (s.box) parts.push("the spoken word in a colour box");
  else if (s.mode === "sweep") parts.push("colour sweeps across the line as you speak");
  else if (s.mode === "active") parts.push("the spoken word in colour");
  else if (s.mode === "keywords") parts.push(s.glow ? "a glowing key word" : "one key word in colour");
  return parts.join(", ");
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The look table to use: the server's catalog layered over the local one. The server's numbers win; this app's wording
 * and order stay; a look only the server knows is appended with a hint written from its fields. Anything malformed is
 * skipped, and no answer at all returns the local table, so the editor works offline and on-device.
 */
export function mergeCaptionCatalog(server: unknown): CaptionStyleSpec[] {
  const local = CAPTION_STYLE_SPECS.map((s) => ({ ...s }));
  const raw = isRecord(server) && Array.isArray(server.styles) ? server.styles : [];
  const extra: CaptionStyleSpec[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id) continue;
    const known = local.find((s) => s.id === entry.id);
    const base: CaptionStyleSpec = known ?? { id: entry.id, label: entry.id, hint: "", upper: false, chunk: 0, mode: "none", highlight: "white", scale: 1, glow: false, ...NO_BOX };
    const next: CaptionStyleSpec = {
      ...base,
      label: typeof entry.label === "string" && entry.label && !known ? entry.label : base.label,
      upper: typeof entry.upper === "boolean" ? entry.upper : base.upper,
      chunk: typeof entry.chunk === "number" && Number.isFinite(entry.chunk) ? Math.max(0, Math.min(6, Math.round(entry.chunk))) : base.chunk,
      mode: typeof entry.mode === "string" && MODES.includes(entry.mode) ? (entry.mode as CaptionLine["mode"]) : base.mode,
      highlight: typeof entry.highlight === "string" ? entry.highlight : base.highlight,
      scale: typeof entry.scale === "number" && entry.scale > 0 ? entry.scale : base.scale,
      glow: typeof entry.glow === "boolean" ? entry.glow : base.glow,
      box: typeof entry.box === "boolean" ? entry.box : base.box,
      box_color: typeof entry.box_color === "string" ? entry.box_color : base.box_color,
      outline: typeof entry.outline === "number" && entry.outline >= 0 ? entry.outline : base.outline,
      weight: entry.weight === "regular" || entry.weight === "heavy" ? entry.weight : base.weight,
    };
    if (!known && !next.hint) next.hint = describeStyle(next);
    if (known) Object.assign(known, next);
    else extra.push(next);
  }
  return [...local, ...extra];
}

/** The picker's rows (value, label, hint) for a look table. */
export function styleChoices(specs: CaptionStyleSpec[]): { value: string; label: string; hint: string }[] {
  return specs.map((s) => ({ value: s.id, label: s.label, hint: s.hint }));
}

export const HIGHLIGHT_COLORS = [
  { value: "auto", label: "Auto (yellow and green)", hex: "#FFD60A" },
  { value: "yellow", label: "Yellow", hex: "#FFD60A" },
  { value: "green", label: "Green", hex: "#39E639" },
  { value: "orange", label: "Orange", hex: "#FF5B2E" },
  { value: "red", label: "Red", hex: "#FF3B30" },
  { value: "pink", label: "Pink", hex: "#FF4FD8" },
  { value: "cyan", label: "Cyan", hex: "#22D3EE" },
  { value: "blue", label: "Blue", hex: "#3B82F6" },
  { value: "purple", label: "Purple", hex: "#A855F7" },
  { value: "white", label: "White", hex: "#FFFFFF" },
] as const;

export const ANIMATIONS = [
  { value: "pop", label: "Pop in" },
  { value: "fade", label: "Fade in" },
  { value: "none", label: "None" },
] as const;

/** The line on screen at `t` (source seconds), if any. */
export function lineAt(lines: CaptionLine[], t: number): CaptionLine | undefined {
  return lines.find((l) => t >= l.start && t < l.end);
}
