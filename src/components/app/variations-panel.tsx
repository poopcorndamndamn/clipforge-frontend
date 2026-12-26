"use client";

import { ArrowUpRight, Minus, Plus, Shuffle, Sparkles } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { EmptyState, ErrorState, Panel, SkeletonRows } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { api, errorMessage } from "@/lib/api";
import { CAPTION_STYLES } from "@/lib/captions";
import { useApiMutation, useApiQuery } from "@/lib/session";
import {
  ALL_VARY,
  MAX_VARIANTS,
  type VariantBatch,
  type VariantItem,
  type VariantRequest,
  type VaryKey,
  VARY_OPTIONS,
  buildRequest,
  clampCount,
  limitMessage,
  mergeVariants,
  normalizeVariants,
  remainingSlots,
  toggleVary,
  uniquenessBand,
} from "@/lib/variants";
import { cn } from "@/lib/utils";

const BAR: Record<ReturnType<typeof uniquenessBand>["tone"], string> = { good: "bg-success", ok: "bg-blue", low: "bg-warning", none: "bg-surface-3" };
const TEXT: Record<ReturnType<typeof uniquenessBand>["tone"], string> = { good: "text-success", ok: "text-blue", low: "text-warning", none: "text-subtle" };

/** A 0 to 100 meter with its number and a word, so it reads without colour. */
function UniquenessMeter({ value, label }: { value: number | null; label: string }) {
  const band = uniquenessBand(value);
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className={cn("tabular whitespace-nowrap font-medium", TEXT[band.tone])}>
          {value === null ? "n/a" : Math.round(value)} <span className="font-normal text-subtle">/ 100 · {band.label}</span>
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value)}
        aria-valuetext={value === null ? "Not scored" : `${Math.round(value)} out of 100, ${band.label}`}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", BAR[band.tone])} style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}

function captionLabel(clip: VariantItem["clip"]): string | null {
  if (!clip.caption_style) return null;
  const style = CAPTION_STYLES.find((c) => c.value === clip.caption_style)?.label ?? clip.caption_style;
  const color = (clip.caption_opts as { highlight?: string } | null | undefined)?.highlight;
  return color && color !== "auto" ? `${style}, ${color}` : style;
}

function VariantRow({ item, fresh, onOpen }: { item: VariantItem; fresh: boolean; onOpen: (id: string) => void }) {
  const style = captionLabel(item.clip);
  return (
    <li className="rounded-xl border border-border bg-surface-2/50 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[13.5px] font-medium">{item.clip.title}</h3>
            {fresh && <span className="label shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[9px] text-accent-strong">New</span>}
          </div>
          {style && item.changes.length === 0 && <p className="mt-0.5 text-xs text-subtle">Captions: {style}</p>}
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={() => onOpen(item.clip.id)} aria-label={`Open ${item.clip.title} in the editor`}>
          Open <ArrowUpRight />
        </Button>
      </div>
      {item.changes.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="What is different">
          {item.changes.map((c) => (
            <li key={c} className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11.5px] text-muted">
              {c}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <UniquenessMeter value={item.uniqueness} label="Uniqueness" />
      </div>
    </li>
  );
}

/**
 * Many draft versions of one clip (caption look, zoom, hook line, crop, accent colour), each scored for how different it is.
 * Creating variations never renders anything: the user opens one in the editor and exports it when they want it.
 */
export function VariationsPanel({ clipId, onOpenClip }: { clipId: string; onOpenClip: (id: string) => void }) {
  const countId = useId();
  const list = useApiQuery<unknown>(["variants", clipId], `/clips/${clipId}/variants`);
  const [count, setCount] = useState(3);
  const [vary, setVary] = useState<VaryKey[]>([...ALL_VARY]);
  const [created, setCreated] = useState<VariantItem[]>([]);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  // another clip: forget what the last one made
  useEffect(() => {
    setCreated([]);
    setFreshIds(new Set());
    setBatch(null);
    setFailure(null);
  }, [clipId]);

  const listed = useMemo<VariantBatch>(() => normalizeVariants(list.data), [list.data]);
  const items = useMemo(() => mergeVariants(listed.variants, created), [listed.variants, created]);
  const remaining = remainingSlots(items.length);
  const effective = clampCount(count, remaining);
  const shownBatch = batch ?? listed.batchUniqueness;

  const create = useApiMutation<VariantRequest, unknown>((req) => api.post(`/clips/${clipId}/variants`, req), {
    invalidate: [["variants", clipId]],
    silentError: true,
    onSuccess: (out) => {
      const made = normalizeVariants(out);
      setFailure(null);
      setCreated((prev) => mergeVariants(prev, made.variants));
      setFreshIds(new Set(made.variants.map((v) => v.clip.id)));
      setBatch(made.batchUniqueness);
    },
  });
  const submit = () => {
    setFailure(null);
    create.mutate(buildRequest(effective, vary), {
      onError: (e) => {
        setFailure(errorMessage(e));
        // a refused request usually means the count changed under us (another tab, or the limit): show the real list
        if (e.status === 400 || e.status === 409) void list.refetch();
      },
    });
  };
  const step = (d: number) => setCount(clampCount(effective + d, remaining));

  return (
    <Panel className="p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Shuffle className="size-4 text-accent-strong" /> Variations
      </h2>
      <p className="mb-4 text-xs text-muted">Make several drafts of this clip that look and open differently. Nothing is rendered until you export one.</p>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={countId} className="text-[13px] font-medium">
            How many
          </label>
          <div role="group" aria-label="Number of variations" className="inline-flex items-center rounded-full border border-border bg-surface-2">
            <Button variant="ghost" size="icon-sm" onClick={() => step(-1)} disabled={remaining === 0 || effective <= 1} aria-label="Fewer variations">
              <Minus />
            </Button>
            <output id={countId} aria-live="polite" className="tabular w-9 text-center text-sm font-semibold">
              {effective}
            </output>
            <Button variant="ghost" size="icon-sm" onClick={() => step(1)} disabled={remaining === 0 || effective >= Math.min(MAX_VARIANTS, remaining)} aria-label="More variations">
              <Plus />
            </Button>
          </div>
        </div>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">What to change</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {VARY_OPTIONS.map((o) => {
              const on = vary.includes(o.key);
              const only = on && vary.length === 1;
              return (
                <label key={o.key} className={cn("flex items-start gap-2.5 rounded-lg border px-3 py-2 text-[13px] transition-colors", on ? "border-border-strong bg-surface-2" : "border-border", only ? "cursor-not-allowed" : "cursor-pointer hover:border-border-strong")}>
                  <Checkbox checked={on} disabled={only} onCheckedChange={() => setVary((v) => toggleVary(v, o.key))} className="mt-0.5" aria-label={o.label} />
                  <span>
                    <span className="block font-medium">{o.label}</span>
                    <span className="block text-xs text-muted">{o.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {vary.length === 1 && <p className="mt-1.5 text-xs text-subtle">At least one thing has to change.</p>}
        </fieldset>

        <div>
          <Button variant="primary" size="sm" className="w-full" loading={create.isPending} disabled={remaining === 0 || list.isError} onClick={submit}>
            <Sparkles /> {remaining === 0 ? "Limit reached" : `Create ${effective} ${effective === 1 ? "variation" : "variations"}`}
          </Button>
          <p className={cn("mt-1.5 text-xs", remaining === 0 ? "text-warning" : "text-subtle")}>{limitMessage(items.length)}</p>
          {failure && (
            <p role="alert" className="mt-2 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">
              {failure}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-border pt-4">
        {list.isPending && <SkeletonRows rows={2} />}
        {list.isError && <ErrorState error={list.error} title="Couldn't load the variations" onRetry={() => void list.refetch()} className="py-8" />}
        {list.isSuccess && items.length === 0 && (
          <EmptyState compact icon={Shuffle} title="No variations yet" description="Pick what to change, choose how many, and create them. Each one lands here as a draft." />
        )}
        {items.length > 0 && (
          <>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h3 className="text-[13px] font-medium">
                {items.length} {items.length === 1 ? "variation" : "variations"}
              </h3>
              {shownBatch !== null && items.length > 1 && (
                <div className="w-60 max-w-[65%]">
                  <UniquenessMeter value={shownBatch} label="Batch spread" />
                </div>
              )}
            </div>
            <ul className="space-y-2.5">
              {items.map((v) => (
                <VariantRow key={v.clip.id} item={v} fresh={freshIds.has(v.clip.id)} onOpen={onOpenClip} />
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}
