"use client";

import { Flame } from "lucide-react";
import type { Clip } from "@/lib/types";
import { cn } from "@/lib/utils";

type Viral = NonNullable<Clip["viral"]>;

const tone = (n: number) => (n >= 8 ? "text-success" : n >= 6.5 ? "text-accent-strong" : n >= 5 ? "text-warning" : "text-danger");
const bar = (n: number) => (n >= 8 ? "bg-success" : n >= 6.5 ? "bg-accent" : n >= 5 ? "bg-warning" : "bg-danger");

/** Small "7.4/10" chip for clip cards. */
export function ViralBadge({ viral, className }: { viral?: Viral | null; className?: string }) {
  if (!viral) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-semibold tabular", className)}
      title={`Viral meter: ${viral.label}. Reels ${viral.reels}, Shorts ${viral.shorts}. An estimate from the clip itself, not a guarantee.`}
    >
      <Flame className={cn("size-3.5", tone(viral.score))} />
      <span className={tone(viral.score)}>{viral.score.toFixed(1)}</span>
      <span className="font-normal text-subtle">/10</span>
    </span>
  );
}

/** Full breakdown for the editor sidebar. */
export function ViralPanel({ viral }: { viral?: Viral | null }) {
  if (!viral) return null;
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Flame className={cn("size-4", tone(viral.score))} /> Viral meter
          </h2>
          <p className="mt-0.5 text-xs text-muted">How well this clip should work as short-form video</p>
        </div>
        <div className="text-right">
          <div className={cn("tabular text-3xl font-semibold leading-none", tone(viral.score))}>{viral.score.toFixed(1)}</div>
          <div className="text-xs text-muted">{viral.label} · out of 10</div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-[13px]">
        <Platform name="Instagram Reels" value={viral.reels} />
        <Platform name="YouTube Shorts" value={viral.shorts} />
      </div>
      <ul className="mt-4 space-y-2.5">
        {viral.parts.map((p) => (
          <li key={p.key}>
            <div className="flex justify-between text-xs">
              <span className="font-medium">{p.label}</span>
              <span className="tabular text-muted">{p.value.toFixed(1)}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div className={cn("h-full rounded-full", bar(p.value))} style={{ width: `${p.value * 10}%` }} />
            </div>
            <div className="mt-0.5 text-[11.5px] text-subtle">{p.note}</div>
          </li>
        ))}
      </ul>
      {viral.tips.length > 0 && (
        <div className="mt-4 rounded-lg border border-border bg-surface-2/60 p-3">
          <div className="mb-1 text-xs font-medium">To score higher</div>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted">
            {viral.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-[11px] text-subtle">An estimate from the clip itself (hook, length, pace, captions). It cannot see your audience or the algorithm.</p>
    </div>
  );
}

function Platform({ name, value }: { name: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2/60 px-3 py-2">
      <div className="text-[11.5px] text-muted">{name}</div>
      <div className={cn("tabular text-lg font-semibold", tone(value))}>
        {value.toFixed(1)}
        <span className="text-xs font-normal text-subtle"> /10</span>
      </div>
    </div>
  );
}
