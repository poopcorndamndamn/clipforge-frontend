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
  /** none: plain; active: the spoken word takes `hl`; keywords: words with `c` take their colour. */
  mode: "none" | "active" | "keywords";
  glow: boolean;
  anim: "none" | "pop" | "fade";
  hl: string;
  scale: number;
  words: CaptionWord[];
}

export const CAPTION_STYLES = [
  { value: "viral", label: "Viral", hint: "2-3 words, ALL CAPS, one key word in colour" },
  { value: "neon", label: "Neon", hint: "Like Viral, with a glowing key word" },
  { value: "pop", label: "Pop", hint: "Each word turns yellow as it is spoken" },
  { value: "bold", label: "Bold", hint: "BIG CAPITALS, orange word highlight" },
  { value: "classic", label: "Classic", hint: "Plain white text" },
] as const;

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
