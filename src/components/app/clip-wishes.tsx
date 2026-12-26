"use client";

import { Field, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { ANIMATIONS, CAPTION_STYLES, HIGHLIGHT_COLORS } from "@/lib/captions";

/** How the owner wants their clips. Every field is optional: leave it on "Auto" and Hilitr decides. */
export interface Wishes {
  prompt: string;
  style: string;
  chunk: string;
  highlight: string;
  animation: string;
  emoji: string; // auto | on | off
  length: string; // auto | short | medium | long
  count: string; // auto | 3 | 5 | 8
}

export const emptyWishes: Wishes = { prompt: "", style: "auto", chunk: "auto", highlight: "auto", animation: "auto", emoji: "auto", length: "auto", count: "auto" };

const LENGTHS: Record<string, { min_s: number; max_s: number }> = { short: { min_s: 15, max_s: 30 }, medium: { min_s: 30, max_s: 45 }, long: { min_s: 45, max_s: 60 } };

export function hasWishes(w: Wishes): boolean {
  return w.prompt.trim().length > 0 || (Object.keys(emptyWishes) as (keyof Wishes)[]).some((k) => k !== "prompt" && w[k] !== "auto");
}

/** The request body for POST /media/{id}/instructions. Menu choices are sent as explicit values; the sentence is read by the server. */
export function wishesToRequest(w: Wishes, extra: { regenerate?: boolean; apply_to_existing?: boolean } = {}) {
  const opts: Record<string, unknown> = {};
  if (w.chunk !== "auto") opts.chunk = Number(w.chunk);
  if (w.highlight !== "auto") opts.highlight = w.highlight;
  if (w.animation !== "auto") opts.animation = w.animation;
  if (w.emoji !== "auto") opts.emoji = w.emoji === "on";
  return {
    prompt: w.prompt.trim() || null,
    caption_style: w.style === "auto" ? null : w.style,
    caption_opts: Object.keys(opts).length ? opts : null,
    ...(LENGTHS[w.length] ?? {}),
    count: w.count === "auto" ? null : Number(w.count),
    regenerate: false,
    apply_to_existing: false,
    ...extra,
  };
}

function Choice({ id, label, value, onChange, disabled, children }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Field label={label} htmlFor={id}>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto</SelectItem>
          {children}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function ClipWishes({ value, onChange, disabled, idPrefix = "wish" }: { value: Wishes; onChange: (w: Wishes) => void; disabled?: boolean; idPrefix?: string }) {
  const set = (patch: Partial<Wishes>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <Field
        label="Describe how you want your clips"
        htmlFor={`${idPrefix}-prompt`}
        optional
        hint="Say what to look for and how it should look. For example: five 30 second clips full of cars, big yellow captions, 3 words at a time, with a pop animation. I look at the pictures, not only the words."
      >
        <Textarea
          id={`${idPrefix}-prompt`}
          rows={3}
          maxLength={1000}
          value={value.prompt}
          disabled={disabled}
          placeholder="Clips full of cars, neon green captions in the middle, no emojis"
          onChange={(e) => set({ prompt: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Choice id={`${idPrefix}-style`} label="Caption style" value={value.style} onChange={(v) => set({ style: v })} disabled={disabled}>
          {CAPTION_STYLES.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </Choice>
        <Choice id={`${idPrefix}-chunk`} label="Words per line" value={value.chunk} onChange={(v) => set({ chunk: v })} disabled={disabled}>
          {[1, 2, 3, 4, 5].map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n} word{n > 1 ? "s" : ""}
            </SelectItem>
          ))}
        </Choice>
        <Choice id={`${idPrefix}-color`} label="Highlight colour" value={value.highlight} onChange={(v) => set({ highlight: v })} disabled={disabled}>
          {HIGHLIGHT_COLORS.filter((c) => c.value !== "auto").map((c) => (
            <SelectItem key={c.value} value={c.value}>
              <span className="inline-block size-2.5 rounded-full align-middle" style={{ background: c.hex }} /> {c.label}
            </SelectItem>
          ))}
        </Choice>
        <Choice id={`${idPrefix}-anim`} label="Caption animation" value={value.animation} onChange={(v) => set({ animation: v })} disabled={disabled}>
          {ANIMATIONS.map((a) => (
            <SelectItem key={a.value} value={a.value}>
              {a.label}
            </SelectItem>
          ))}
        </Choice>
        <Choice id={`${idPrefix}-emoji`} label="Emojis" value={value.emoji} onChange={(v) => set({ emoji: v })} disabled={disabled}>
          <SelectItem value="on">Yes, add emojis</SelectItem>
          <SelectItem value="off">No emojis</SelectItem>
        </Choice>
        <Choice id={`${idPrefix}-length`} label="Clip length" value={value.length} onChange={(v) => set({ length: v })} disabled={disabled}>
          <SelectItem value="short">Short, 15 to 30 s</SelectItem>
          <SelectItem value="medium">Medium, 30 to 45 s</SelectItem>
          <SelectItem value="long">Long, 45 to 60 s</SelectItem>
        </Choice>
        <Choice id={`${idPrefix}-count`} label="How many clips" value={value.count} onChange={(v) => set({ count: v })} disabled={disabled}>
          {[3, 5, 8].map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n} clips
            </SelectItem>
          ))}
        </Choice>
      </div>
      <p className="text-xs text-subtle">Anything you pick from the menus wins over the sentence. Leave everything on Auto to let Hilitr choose.</p>
    </div>
  );
}
