"use client";

import { useCallback, useEffect, useState } from "react";
import type { CaptionLine } from "./captions";
import { HIGHLIGHT_COLORS } from "./captions";

/**
 * Caption looks drawn by this app on top of the server's caption layout (which words, when, which are lit).
 *
 * "card" is the look of the clip cards on the Hilitr website: heavy Inter Tight capitals, tight tracking, and the lit
 * word or phrase set in a solid colour box with contrasting text. The editor preview and the on-device renderer both
 * draw it from this file, so what you see is what renders. The server renderer does not know it yet: a clip set to
 * Card renders on the server in the Viral style it is built on (the editor says so before you render).
 *
 * The choice is stored per clip in this browser, because the server's clip settings only accept its own styles.
 */
export type CaptionLook = "card";

export const CARD_BASE_STYLE = "viral"; // the server style whose layout Card draws: 2-3 words, ALL CAPS, key words lit
export const CARD_DEFAULT_BOX = "#FF3B1F"; // REC red, as on the website
export const CARD_FONT_FAMILY = '"Inter Tight Variable", "Inter Tight", "Arial Black", Arial, sans-serif';
export const CARD_WEIGHT = 800;
export const CARD_TRACKING_EM = -0.035;
/** Card sets type about 1.5x the subtitle size, so the default lands near the website cards (caption ~10% of the width). */
export const CARD_SCALE = 1.5;

const KEY = "clipforge.caption-look.v1";
const DEFAULT_KEY = "clipforge.caption-look.default.v1";

/** Whether clips without their own choice use Card. */
export function readDefaultLook(): CaptionLook | null {
  try {
    return localStorage.getItem(DEFAULT_KEY) === "card" ? "card" : null;
  } catch {
    return null;
  }
}

// per clip: "card", or "none" when the clip opted out of a Card default
function readAll(): Record<string, CaptionLook | "none"> {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, CaptionLook | "none">) : {};
  } catch {
    return {}; // storage blocked or corrupt: no looks
  }
}

/** The look saved for a clip in this browser, if any. */
export function readLook(clipId: string): CaptionLook | null {
  const own = readAll()[clipId];
  if (own === "card") return "card";
  if (own === "none") return null;
  return readDefaultLook();
}

function writeLook(clipId: string, look: CaptionLook | null): void {
  const all = readAll();
  all[clipId] = look ?? "none";
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    console.warn("Caption look not saved: it applies for this visit only.");
  }
}

export function useCaptionLook(clipId: string | undefined): [CaptionLook | null, (look: CaptionLook | null) => void] {
  const [look, setLook] = useState<CaptionLook | null>(null);
  useEffect(() => {
    if (clipId) setLook(readLook(clipId));
  }, [clipId]);
  const set = useCallback(
    (next: CaptionLook | null) => {
      if (!clipId) return;
      writeLook(clipId, next);
      setLook(next);
    },
    [clipId],
  );
  return [look, set];
}

/** The box colour: the clip's chosen highlight colour, or REC red when it uses the style default. */
export function cardBoxColor(highlight: string | null | undefined): string {
  if (!highlight || highlight === "auto") return CARD_DEFAULT_BOX;
  return HIGHLIGHT_COLORS.find((c) => c.value === highlight)?.hex ?? CARD_DEFAULT_BOX;
}

function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const full = n.length === 3 ? n.replace(/./g, (c) => c + c) : n;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Ink or white on the box, whichever reads better (REC red takes ink, as on the website). */
export function cardTextOn(box: string): string {
  const L = luminance(box);
  const onInk = (L + 0.05) / (0.0033 + 0.05); // #0b0b0b
  const onWhite = 1.05 / (L + 0.05);
  return onInk >= onWhite ? "#0B0B0B" : "#FFFFFF";
}

/**
 * Which words of a line sit in the box at time `t`: key words in keyword layouts, the spoken word in active layouts.
 * Returned as runs of consecutive indexes so a lit phrase shares one box, like the website cards.
 */
export function litRuns(line: CaptionLine, t: number): number[][] {
  const lit = line.words.map((w) => {
    if (w.emoji) return false;
    if (line.mode === "keywords") return !!w.c;
    if (line.mode === "active") return t >= w.s && t < w.e;
    return false;
  });
  // A keyword line with nothing marked still gets a box on its longest word, so every Card line has its anchor.
  if (line.mode !== "active" && !lit.some(Boolean) && line.words.length) {
    let best = 0;
    for (let i = 1; i < line.words.length; i++) {
      const w = line.words[i]!;
      if (!w.emoji && w.t.length > line.words[best]!.t.length) best = i;
    }
    lit[best] = true;
  }
  const runs: number[][] = [];
  lit.forEach((on, i) => {
    if (!on) return;
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else runs.push([i]);
  });
  return runs;
}

/** The "use Card for every clip" switch. Clips that picked another style keep it. */
export function useDefaultLook(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readDefaultLook() === "card"), []);
  const set = useCallback((next: boolean) => {
    try {
      if (next) localStorage.setItem(DEFAULT_KEY, "card");
      else localStorage.removeItem(DEFAULT_KEY);
    } catch {
      console.warn("Caption default not saved: it applies for this visit only.");
    }
    setOn(next);
  }, []);
  return [on, set];
}
