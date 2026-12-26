"use client";

import { Info } from "lucide-react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { radioFocusTarget } from "@/lib/editor-keys";
import { LAYOUT_OPTIONS, type Layout, type Panel, layoutHint, previewPanels } from "@/lib/layouts";
import { cn } from "@/lib/utils";

/** Diagrams are drawn at the real output scale (1080 x 1920) from a 16:9 source, so they show the true proportions. */
const W = 1080;
const H = 1920;
const SRC_W = 1920;
const SRC_H = 1080;

/** A wide shot: two people at a table. Drawn in source pixels (1920 x 1080), placed by the caller. */
function WideScene() {
  return (
    <g>
      <rect width={SRC_W} height={SRC_H} className="fill-surface-3" />
      <rect y={760} width={SRC_W} height={320} className="fill-border-strong" />
      <circle cx={620} cy={430} r={120} className="fill-muted" />
      <path d="M440 760 Q440 580 620 580 Q800 580 800 760 Z" className="fill-muted" />
      <circle cx={1300} cy={450} r={115} className="fill-accent" />
      <path d="M1125 760 Q1125 595 1300 595 Q1475 595 1475 760 Z" className="fill-accent" />
    </g>
  );
}

/** The speaker close up, filling a panel of any shape. */
function CloseUp({ p, id }: { p: Panel; id: string }) {
  const b = p.border ?? 0;
  const x = p.x + b;
  const y = p.y + b;
  const w = p.w - 2 * b;
  const h = p.h - 2 * b;
  const r = Math.min(w, h) * 0.2;
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  return (
    <g>
      {b > 0 && <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={14} className="fill-foreground" />}
      <clipPath id={id}>
        <rect x={x} y={y} width={w} height={h} rx={b > 0 ? 10 : 0} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect x={x} y={y} width={w} height={h} className="fill-surface-3" />
        <circle cx={cx} cy={cy} r={r} className="fill-accent" />
        <path d={`M${cx - r * 1.9} ${y + h} Q${cx - r * 1.9} ${cy + r * 1.25} ${cx} ${cy + r * 1.25} Q${cx + r * 1.9} ${cy + r * 1.25} ${cx + r * 1.9} ${y + h} Z`} className="fill-accent" />
      </g>
    </g>
  );
}

/** The whole wide frame fitted inside a panel, over black or over a blurred copy. */
function FullFrame({ p, id }: { p: Panel; id: string }) {
  const fit = Math.min(p.w / SRC_W, p.h / SRC_H);
  const dw = SRC_W * fit;
  const dh = SRC_H * fit;
  const dx = p.x + (p.w - dw) / 2;
  const dy = p.y + (p.h - dh) / 2;
  const cover = Math.max(p.w / SRC_W, p.h / SRC_H);
  return (
    <g>
      <rect x={p.x} y={p.y} width={p.w} height={p.h} className="fill-background" />
      {p.backdrop === "blur" && (
        <g opacity={0.4} filter={`url(#${id}-blur)`} transform={`translate(${p.x + (p.w - SRC_W * cover) / 2} ${p.y + (p.h - SRC_H * cover) / 2}) scale(${cover})`}>
          <WideScene />
        </g>
      )}
      <g transform={`translate(${dx} ${dy}) scale(${fit})`}>
        <WideScene />
      </g>
    </g>
  );
}

/** A small 9:16 drawing of a layout, built from the same panels the renderers draw. */
function LayoutDiagram({ layout }: { layout: Layout }) {
  const id = useId().replace(/:/g, "");
  const panels = previewPanels(layout, W, H, SRC_W, SRC_H);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="h-[76px] w-auto shrink-0 overflow-hidden rounded-[5px] ring-1 ring-border-strong">
      <defs>
        <filter id={`${id}-blur`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation={60} />
        </filter>
      </defs>
      <rect width={W} height={H} className="fill-background" />
      {panels.map((p, i) =>
        p.kind === "full" ? <FullFrame key={i} p={p} id={id} /> : <CloseUp key={i} p={p} id={`${id}-c${i}`} />,
      )}
    </svg>
  );
}

export interface LayoutPickerProps {
  value: Layout;
  onChange: (layout: Layout) => void;
  /** The source video's size, when known: stack and pip need a wide one. */
  sourceWidth: number | null;
  sourceHeight: number | null;
  disabled?: boolean;
  className?: string;
}

/**
 * How the picture is laid out in the vertical frame: fill, whole frame, stacked (full shot over a close-up) or picture in
 * picture. A radio group: Tab reaches the chosen card, arrow keys move between the cards, Space or Enter chooses. Arrows do not
 * choose, because every choice is saved to the clip.
 */
export function LayoutPicker({ value, onChange, sourceWidth, sourceHeight, disabled = false, className }: LayoutPickerProps) {
  const labelId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(0, LAYOUT_OPTIONS.findIndex((o) => o.value === value));

  // The card the arrow keys have reached. Null outside the group, so Tab always comes back to the chosen card.
  const [reached, setReached] = useState<number | null>(null);
  const tabStop = reached ?? current;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = radioFocusTarget(e, index, LAYOUT_OPTIONS.length);
    if (next === null) return;
    e.preventDefault();
    refs.current[next]?.focus();
  };

  return (
    <div className={className}>
      <p id={labelId} className="mb-2 text-[13px] font-medium">
        Layout
      </p>
      <div role="radiogroup" aria-labelledby={labelId} aria-disabled={disabled || undefined} className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setReached(null)}>
        {LAYOUT_OPTIONS.map((o, i) => {
          const checked = o.value === value;
          const hint = layoutHint(o.value, sourceWidth, sourceHeight);
          const hintId = `${labelId}-${o.value}-hint`;
          const descId = `${labelId}-${o.value}-desc`;
          return (
            <button
              key={o.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-describedby={hint ? `${descId} ${hintId}` : descId}
              tabIndex={i === tabStop ? 0 : -1}
              disabled={disabled}
              onFocus={() => setReached(i)}
              onClick={() => onChange(o.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "group relative flex items-start gap-3 rounded-xl border p-2.5 text-left transition-[border-color,background-color] duration-150 ease-out",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                "disabled:cursor-not-allowed disabled:opacity-50",
                checked ? "border-accent/70 bg-accent/[0.06]" : "border-border bg-surface-2/50 enabled:hover:border-border-strong",
              )}
            >
              <LayoutDiagram layout={o.value} />
              <span className="min-w-0 flex-1 pt-0.5">
                <span className="flex items-center gap-2">
                  <span className="text-[13px] font-medium">{o.label}</span>
                  {/* the choice is shown by this mark and the border, not by colour alone */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "ml-auto grid size-4 shrink-0 place-items-center rounded-full border",
                      checked ? "border-accent bg-accent" : "border-border-strong",
                    )}
                  >
                    {checked && <span className="size-1.5 rounded-full bg-on-accent" />}
                  </span>
                </span>
                <span id={descId} className="mt-0.5 block text-xs leading-snug text-muted">
                  {o.description}
                </span>
                {hint && (
                  <span id={hintId} className="mt-1.5 flex items-start gap-1 text-[11.5px] leading-snug text-warning">
                    <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
                    {hint}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
