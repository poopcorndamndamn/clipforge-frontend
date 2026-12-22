"use client";

import { BookmarkPlus, Check, Layers, Palette, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useConfirm } from "@/components/app/confirm";
import { EmptyState, ErrorState, Panel, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/controls";
import { Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useCaptionCatalog } from "@/lib/caption-catalog";
import type { CaptionStyleSpec } from "@/lib/captions";
import {
  MAX_NAME,
  MAX_PRESETS,
  type ApplyBulkResult,
  type ApplyClipResult,
  type MyPreset,
  type PresetLayout,
  type PresetSettings,
  type SavePresetRequest,
  type Swatch,
  buildSaveRequest,
  bulkReaches,
  bulkResultMessage,
  clipHasLook,
  describeSettings,
  formatSaved,
  nameProblem,
  nameProblemMessage,
  normalizeApplied,
  normalizeBulk,
  normalizePresetList,
  presetErrorMessage,
  swatchFor,
} from "@/lib/presets";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { Clip } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What the last Apply did, kept with the clip it was for so it never shows under another clip. */
type Outcome = { clipId: string; text: string; lines: string[] };

/** A 24 by 16 sketch of a layout, so a style that changes the layout shows it without relying on words alone. */
function LayoutGlyph({ layout }: { layout: PresetLayout }) {
  return (
    <svg viewBox="0 0 24 16" className="h-4 w-6 text-white/70" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <rect x="0.6" y="0.6" width="22.8" height="14.8" rx="2" />
      {layout === "stack" && <path d="M0.6 6h22.8" />}
      {layout === "pip" && <rect x="13" y="8" width="8" height="6" rx="1" />}
      {layout === "blur_fit" && <rect x="6" y="3" width="12" height="10" rx="1" strokeDasharray="2 1.4" />}
    </svg>
  );
}

/** The real caption look on a sample line, over a dark frame. Decorative: the chips beside it say the same in words. */
function SwatchTile({ swatch, layout }: { swatch: Swatch; layout?: PresetLayout }) {
  return (
    <div aria-hidden className="relative grid h-16 place-items-center overflow-hidden rounded-lg border border-border bg-black px-2">
      {swatch.kind === "off" ? (
        <span className="text-xs font-medium text-white/50 line-through decoration-white/40">no captions</span>
      ) : (
        <p
          className="text-center leading-tight text-white"
          style={{
            fontSize: swatch.size,
            fontWeight: swatch.heavy ? 800 : 500,
            letterSpacing: swatch.heavy ? "-0.01em" : undefined,
            textShadow: [swatch.outline > 0 ? `0 0 ${swatch.outline}px #000, 0 1px ${swatch.outline}px #000` : "", swatch.glow ? `0 0 8px ${swatch.color}` : ""].filter(Boolean).join(", ") || undefined,
          }}
        >
          {swatch.words.map((w, i) => (
            <span
              key={i}
              className={cn(w.lit && swatch.box && "rounded-[0.2em] px-[0.25em]")}
              style={w.lit ? (swatch.box ? { backgroundColor: swatch.color, color: swatch.ink, textShadow: "none" } : { color: swatch.color }) : undefined}
            >
              {w.text}
              {i < swatch.words.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
      )}
      {layout && layout !== "crop" && (
        <span className="absolute right-1.5 top-1.5">
          <LayoutGlyph layout={layout} />
        </span>
      )}
    </div>
  );
}

function StyleCard({
  name,
  blurb,
  settings,
  specs,
  current,
  busy,
  applying,
  meta,
  onApply,
  onDelete,
}: {
  name: string;
  blurb?: string;
  settings: PresetSettings;
  specs: readonly CaptionStyleSpec[];
  current: boolean;
  busy: boolean;
  applying: boolean;
  meta?: string;
  onApply: () => void;
  onDelete?: () => void;
}) {
  const chips = describeSettings(settings, specs);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2/50 p-3">
      <SwatchTile swatch={swatchFor(settings, specs)} layout={settings.layout} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h4 className="truncate text-[13.5px] font-medium">{name}</h4>
          {current && (
            <Badge tone="success" className="shrink-0">
              <Check className="size-3" /> On this clip
            </Badge>
          )}
        </div>
        {blurb && <p className="mt-0.5 text-xs text-muted">{blurb}</p>}
        {meta && <p className="mt-0.5 text-xs text-subtle">{meta}</p>}
        {chips.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1" aria-label="What this style sets">
            {chips.map((c) => (
              <li key={c} className="rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] text-muted">
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-auto flex gap-2">
        <Button variant="secondary" size="sm" className="flex-1" loading={applying} disabled={busy && !applying} onClick={onApply} aria-label={`Apply ${name} to this clip`}>
          Apply
        </Button>
        {onDelete && (
          <Button variant="ghost" size="icon-sm" disabled={busy} onClick={onDelete} aria-label={`Delete ${name}`}>
            <Trash2 />
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * Saved looks for a clip: the ready-made styles, the user's own, "Save this look", Apply to this clip, and Apply to every
 * clip of the video. A style only changes the settings it names; start, end and title are never touched.
 */
export function StylePresetsPanel({
  clip,
  onClipChange,
  onBulkStyled,
  saveFirst,
  mediaId,
}: {
  clip: Clip;
  onClipChange: (clip: Clip) => void;
  /** Called when "apply to multiple clips" included this clip. Its new settings arrive with the refetch. */
  onBulkStyled?: () => void;
  /** Saves edits still waiting on the page and gives the saved clip. If it fails, nothing is applied and the reason is shown. */
  saveFirst?: () => Promise<Clip | undefined>;
  mediaId: string;
}) {
  const confirm = useConfirm();
  const nameId = useId();
  const bulkId = useId();
  const { styles: specs } = useCaptionCatalog();
  const list = useApiQuery<unknown>(["style-presets"], "/style-presets");
  const [name, setName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [bulkChoice, setBulkChoice] = useState("");
  const [onlyDrafts, setOnlyDrafts] = useState(true);
  const [wholeProject, setWholeProject] = useState(false);
  const destination = wholeProject ? "this project" : "this video";
  const batchLabel = onlyDrafts ? "draft clips" : "all clips";

  const presets = normalizePresetList(list.data);
  const mineIds = presets.mine.map((p) => p.id).join(",");
  const mineHeading = useRef<HTMLHeadingElement>(null);
  const deletedId = useRef<string | null>(null);
  const all = [...presets.builtin, ...presets.mine];
  const bulkPick = all.some((p) => p.id === bulkChoice) ? bulkChoice : (all[0]?.id ?? "");
  const problem = nameProblem(name, presets.mine);
  const problemText = nameProblemMessage(problem);

  const apply = useApiMutation<{ id: string; title: string }, ApplyClipResult>(
    async (p) => {
      await saveFirst?.();
      return normalizeApplied(await api.post<unknown>(`/clips/${clip.id}/apply-preset`, { preset_id: p.id }));
    },
    { invalidate: [["clip"], ["clips"], ["caption-layout"], ["post-pack"]], silentError: true },
  );
  const bulk = useApiMutation<{ id: string; target: string; drafts: boolean }, ApplyBulkResult & { reachedThis: boolean }>(
    async (p) => {
      const status = ((await saveFirst?.()) ?? clip).status; // saving an edit can turn a rendered clip back into a draft
      const result = normalizeBulk(await api.post<unknown>(`${p.target}/apply-preset`, { preset_id: p.id, only_drafts: p.drafts }));
      return { ...result, reachedThis: bulkReaches(status, p.drafts) };
    },
    { success: bulkResultMessage, silentError: true },
  );
  const save = useApiMutation<SavePresetRequest, unknown>(async (req) => {
    await saveFirst?.(); // the style is captured from the saved clip
    return api.post<unknown>("/style-presets", req);
  }, {
    invalidate: [["style-presets"]],
    success: "Style saved",
    silentError: true,
    onSuccess: () => {
      setName("");
      setSaveError(null);
    },
  });
  const remove = useApiMutation<MyPreset, void>((p) => api.del(`/style-presets/${p.id}`), { invalidate: [["style-presets"]], success: "Style deleted", silentError: true });

  const busy = save.isPending || apply.isPending || bulk.isPending || remove.isPending;
  const applyingId = apply.isPending ? apply.variables?.id : undefined;

  const applyToClip = (p: { id: string; name: string }) => {
    setOutcome(null);
    setActionError(null);
    apply.mutate(
      { id: p.id, title: p.name },
      {
        onError: (e) => setActionError(presetErrorMessage(e)),
        onSuccess: (r) => {
          setOutcome({ clipId: clip.id, text: r.applied.length > 0 ? `${p.name} applied to this clip` : `This clip already looks like ${p.name}`, lines: r.applied });
          if (r.clip) onClipChange(r.clip);
        },
      },
    );
  };

  const applyToBatch = async () => {
    const p = all.find((x) => x.id === bulkPick);
    if (!p) return;
    const r = await confirm({
      title: `Apply ${p.name} to ${batchLabel} in ${destination}?`,
      description: `Captions, layout and title card change on ${onlyDrafts ? "every draft clip" : "every clip"} in ${destination} to match this style. Start, end and titles stay as they are.`,
      confirmLabel: wholeProject ? "Apply across project" : "Apply to video",
    });
    if (!r.confirmed) return;
    setOutcome(null);
    setActionError(null);
    bulk.mutate(
      { id: p.id, target: wholeProject ? `/projects/${clip.project_id}` : `/media/${mediaId}`, drafts: onlyDrafts },
      {
        onError: (e) => setActionError(presetErrorMessage(e)),
        onSuccess: (res) => {
          setOutcome({ clipId: clip.id, text: `${p.name}: ${bulkResultMessage(res)}`, lines: [] });
          if (res.reachedThis) onBulkStyled?.();
        },
      },
    );
  };

  const deleteMine = async (p: MyPreset) => {
    const r = await confirm({ title: `Delete ${p.name}?`, description: "The saved style is removed. Clips that already use it keep how they look.", confirmLabel: "Delete style", tone: "danger" });
    if (!r.confirmed) return;
    setActionError(null);
    remove.mutate(p, { onError: (e) => setActionError(presetErrorMessage(e)), onSuccess: () => { deletedId.current = p.id; } });
  };
  // The Delete button leaves with its card, which would drop keyboard focus to the top of the page: put it on the list's heading.
  useEffect(() => {
    if (!deletedId.current || mineIds.split(",").includes(deletedId.current)) return;
    deletedId.current = null;
    if (!document.activeElement || document.activeElement === document.body) mineHeading.current?.focus();
  }, [mineIds]);

  const submitSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    setSaveError(null);
    save.mutate(buildSaveRequest(name, clip.id), { onError: (err) => setSaveError(presetErrorMessage(err)) });
  };

  const shownOutcome = outcome && outcome.clipId === clip.id ? outcome : null;

  return (
    <Panel className="@container p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Palette className="size-4 text-accent-strong" /> Styles
      </h2>
      <p className="mb-4 text-xs text-muted">Pick a look for captions, layout and title card in one tap. Start, end and title are never changed.</p>

      <div role="status">
        {shownOutcome && (
          <div className="mb-4 rounded-lg border border-success/25 bg-success/5 px-3 py-2.5 text-xs">
            <p className="font-medium text-success">{shownOutcome.text}</p>
            {shownOutcome.lines.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 text-muted">
                {shownOutcome.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {actionError && (
        <p role="alert" className="mb-4 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger">
          {actionError}
        </p>
      )}

      <form onSubmit={submitSave} className="rounded-xl border border-border bg-surface-2/40 p-3.5">
        <label htmlFor={nameId} className="text-[13px] font-medium">
          Save this look
        </label>
        <p className="mt-0.5 text-xs text-muted">Keeps this clip&apos;s captions, layout and title card as a style you can use on other clips.</p>
        <div className="mt-2.5 flex gap-2">
          <Input
            id={nameId}
            value={name}
            maxLength={MAX_NAME}
            onChange={(e) => {
              setName(e.target.value);
              setSaveError(null);
            }}
            placeholder="Name, for example Late night"
            aria-invalid={problem === "taken" || problem === "limit" || saveError !== null ? true : undefined}
            aria-describedby={`${nameId}-hint`}
            autoComplete="off"
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="primary" size="sm" className="h-9 shrink-0" loading={save.isPending} disabled={busy || problem !== null}>
            <BookmarkPlus /> Save style
          </Button>
        </div>
        <p id={`${nameId}-hint`} className={cn("mt-1.5 text-xs", problemText || saveError ? "text-danger" : "text-subtle")} role={saveError ? "alert" : undefined}>
          {saveError ?? problemText ?? `${presets.mine.length} of ${MAX_PRESETS} saved.`}
        </p>
      </form>

      <div className="mt-5">
        {list.isPending && <SkeletonRows rows={3} />}
        {list.isError && <ErrorState error={list.error} title="Couldn't load the styles" onRetry={() => void list.refetch()} className="py-8" />}
        {list.isSuccess && (
          <>
            <section aria-labelledby={`${bulkId}-ready`}>
              <h3 id={`${bulkId}-ready`} className="mb-2 text-[13px] font-medium">
                Ready-made
              </h3>
              {presets.builtin.length === 0 ? (
                <p className="text-xs text-muted">No ready-made styles came back from the server.</p>
              ) : (
                <ul className="grid gap-3 @lg:grid-cols-2">
                  {presets.builtin.map((p) => (
                    <StyleCard key={p.id} name={p.name} blurb={p.blurb} settings={p.settings} specs={specs} current={clipHasLook(clip, p.settings)} busy={busy} applying={applyingId === p.id} onApply={() => applyToClip(p)} />
                  ))}
                </ul>
              )}
            </section>

            <section className="mt-6" aria-labelledby={`${bulkId}-mine`}>
              <h3 id={`${bulkId}-mine`} ref={mineHeading} tabIndex={-1} className="mb-2 rounded text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30">
                My styles
              </h3>
              {presets.mine.length === 0 ? (
                <EmptyState compact icon={Palette} title="Nothing saved yet" description="Set up captions, layout and title card the way you like, then save the look above." />
              ) : (
                <ul className="grid gap-3 @lg:grid-cols-2">
                  {presets.mine.map((p) => (
                    <StyleCard
                      key={p.id}
                      name={p.name}
                      settings={p.settings}
                      specs={specs}
                      meta={formatSaved(p.created_at) ? `Saved ${formatSaved(p.created_at)}` : undefined}
                      current={clipHasLook(clip, p.settings)}
                      busy={busy}
                      applying={applyingId === p.id}
                      onApply={() => applyToClip(p)}
                      onDelete={() => void deleteMine(p)}
                    />
                  ))}
                </ul>
              )}
            </section>

            {all.length > 0 && (
              <section className="mt-6 rounded-xl border border-border bg-surface-2/40 p-3.5" aria-labelledby={`${bulkId}-all`}>
                <h3 id={`${bulkId}-all`} className="flex items-center gap-2 text-[13px] font-medium">
                  <Layers className="size-3.5 text-accent-strong" /> Apply a style to multiple clips
                </h3>
                <p className="mt-0.5 text-xs text-muted">Choose where to apply the style. You can review the scope before saving.</p>
                <label className="mt-3 block text-xs text-muted">
                  Apply within
                  <select className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground"
                    value={wholeProject ? "project" : "video"} disabled={busy}
                    onChange={(e) => { setWholeProject(e.target.value === "project"); setOnlyDrafts(true); }}>
                    <option value="video">This video</option>
                    <option value="project">Entire project</option>
                  </select>
                </label>
                <label htmlFor={bulkId} className="mt-3 block text-xs text-muted">
                  Style
                </label>
                <select
                  id={bulkId}
                  value={bulkPick}
                  onChange={(e) => setBulkChoice(e.target.value)}
                  disabled={busy}
                  className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <optgroup label="Ready-made">
                    {presets.builtin.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                  {presets.mine.length > 0 && (
                    <optgroup label="My styles">
                      {presets.mine.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[13px]">
                  <Checkbox checked={onlyDrafts} onCheckedChange={(v) => setOnlyDrafts(v === true)} className="mt-0.5" aria-label="Only clips that are still drafts" />
                  <span>
                    <span className="block font-medium">Only clips that are still drafts</span>
                    <span className="block text-xs text-muted">Leaves clips you have already rendered or finished alone.</span>
                  </span>
                </label>
                <Button variant="secondary" size="sm" className="mt-3 w-full" loading={bulk.isPending} disabled={busy && !bulk.isPending} onClick={() => void applyToBatch()}>
                  Apply to {batchLabel} in {destination}
                </Button>
              </section>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
