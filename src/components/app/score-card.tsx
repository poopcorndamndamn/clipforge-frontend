"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Undo2, Check, RotateCw, ThumbsDown, ThumbsUp, TriangleAlert, Wand2, Wrench, X } from "lucide-react";
import { useState } from "react";
import { Panel } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { api, ApiError, errorMessage } from "@/lib/api";
import {
  autoFixSummary,
  canUndoPolish,
  type UndoPolishResult,
  autopolishHeadline,
  FIX_AT,
  formatAdjustment,
  formatGain,
  formatPartPoints,
  nextRating,
  partPercent,
  partTone,
  POST_AT,
  resolveParts,
  resolveScore100,
  resolveVerdict,
  sortFixes,
  tasteLine,
  undoFailureStands,
  verdictMeta,
  type AutopolishResult,
  type RatingResult,
  type RatingValue,
  type ScoreFix,
  type ScoreViral,
  type Verdict,
} from "@/lib/scoring";
import { useApiMutation, useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

/** The slice of a clip the card reads. The page's own clip type fits as long as its `viral` matches `ScoreViral`. */
export type ScoreCardClip = { id: string; updated_at?: string; can_undo_polish?: boolean; viral?: ScoreViral | null };

type Props<C extends ScoreCardClip> = {
  clip: C;
  /** Called with the fresh clip after Auto-polish, so the page can adopt it. */
  onClipChange: (clip: C) => void;
  /** Parent is still fetching the clip. */
  loading?: boolean;
  /** Parent failed to fetch the clip; shown with a retry button when `onRetry` is given. */
  error?: string | null;
  onRetry?: () => void;
  className?: string;
};

const VERDICT_ICON: Record<Verdict, typeof Check> = { post: Check, fix: Wrench, skip: X };

/** 0-100 score, verdict, weighted parts, ordered fixes with Auto-polish, and a taste rating. Hilitr only scores: it never posts. */
export function ScoreCard<C extends ScoreCardClip>({ clip, onClipChange, loading, error, onRetry, className }: Props<C>) {
  if (loading) return <CardShell className={className}><Skeleton /></CardShell>;
  if (error) {
    return (
      <CardShell className={className}>
        <div role="alert" className="flex items-start gap-2.5 text-[13px]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Could not load the score</p>
            <p className="mt-0.5 text-xs text-muted">{error}</p>
            {onRetry && (
              <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
                <RotateCw /> Try again
              </Button>
            )}
          </div>
        </div>
      </CardShell>
    );
  }
  if (!clip.viral) {
    return (
      <CardShell className={className}>
        <p className="text-[13px] font-medium">No score yet</p>
        <p className="mt-0.5 text-xs text-muted">A score needs speech to read. Once this clip has a transcript, the hook, pace and clarity are rated here.</p>
      </CardShell>
    );
  }
  return (
    <CardShell className={className}>
      {/* Keyed by clip so ratings and the Auto-polish result never carry over to another clip. */}
      <ScoreBody key={clip.id} clip={clip} viral={clip.viral} onClipChange={onClipChange} />
    </CardShell>
  );
}

function CardShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Panel className={cn("p-5", className)} aria-label="Clip score">
      {children}
    </Panel>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading score" className="space-y-4">
      <div className="h-10 w-40 animate-pulse rounded-md bg-surface-3" />
      <div className="h-1.5 animate-pulse rounded-full bg-surface-3" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-7 animate-pulse rounded-md bg-surface-2" />
        ))}
      </div>
    </div>
  );
}

function ScoreBody<C extends ScoreCardClip>({ clip, viral, onClipChange }: { clip: C; viral: ScoreViral; onClipChange: (clip: C) => void }) {
  const score = resolveScore100(viral);
  const verdict = resolveVerdict(viral);
  const meta = verdictMeta(verdict);
  const Icon = VERDICT_ICON[verdict];
  const fixes = sortFixes(viral.fixes);
  const auto = autoFixSummary(viral.fixes);
  const line = tasteLine(viral.taste);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Score</h2>
          <p className="mt-0.5 text-xs text-muted">{viral.verdict_label || meta.label}</p>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", meta.chipClass)}>
          <Icon className="size-3.5" aria-hidden />
          {meta.chip}
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className={cn("tabular text-5xl font-semibold leading-none", meta.text)}>{score}</span>
        <span className="text-sm text-subtle">/ 100</span>
        {viral.taste?.active && viral.taste.adjustment !== 0 && (
          <span className="tabular ml-auto text-xs text-muted" title="How much your ratings moved this score">
            Your taste {formatAdjustment(viral.taste.adjustment)}
          </span>
        )}
      </div>
      <Meter score={score} barClass={meta.bar} />

      <ul className="mt-5 space-y-3" aria-label="Score breakdown">
        {resolveParts(viral).map((p) => {
          const t = partTone(p.value);
          const points = formatPartPoints(p);
          return (
            <li key={p.key}>
              <div className="flex justify-between gap-3 text-xs">
                <span className="font-medium">{p.label}</span>
                {points ? (
                  <span className={cn("tabular", t.text)}>
                    {points}
                    <span className="text-subtle"> pts</span>
                  </span>
                ) : (
                  <span className={cn("tabular", t.text)}>
                    {p.value.toFixed(1)}
                    <span className="text-subtle"> /10</span>
                  </span>
                )}
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3" role="presentation">
                <div className={cn("h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500", t.bar)} style={{ width: `${partPercent(p.value)}%` }} />
              </div>
              <p className="mt-0.5 text-[11.5px] text-subtle">{p.note}</p>
            </li>
          );
        })}
      </ul>

      <FixReport clip={clip} score={score} fixes={fixes} autoCount={auto.count} autoPoints={auto.points} onClipChange={onClipChange} />
      {viral.fixes === undefined && viral.tips.length > 0 && <LegacyTips tips={viral.tips} />}
      <RatingRow clipId={clip.id} initial={viral.my_rating ?? null} />
      {line && <p className="mt-3 text-xs text-muted">{line}</p>}

      <p className="mt-4 text-[11px] text-subtle">An estimate from the clip itself. It cannot see your audience or the algorithm, and Hilitr never posts for you.</p>
    </div>
  );
}

/** Track 0-100 with ticks where Skip becomes Fix and Fix becomes Post. */
function Meter({ score, barClass }: { score: number; barClass: string }) {
  return (
    <div className="mt-3">
      <div className="relative h-2 rounded-full bg-surface-3" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label="Score out of 100">
        <div className={cn("h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500", barClass)} style={{ width: `${score}%` }} />
        {[FIX_AT, POST_AT].map((at) => (
          <span key={at} className="absolute -top-0.5 h-3 w-px bg-background/80" style={{ left: `${at}%` }} aria-hidden />
        ))}
      </div>
      <div className="relative mt-1 h-3.5 text-[10.5px] text-subtle" aria-hidden>
        <span className="absolute left-0">Skip</span>
        <span className="tabular absolute -translate-x-1/2" style={{ left: `${FIX_AT}%` }}>{FIX_AT}</span>
        <span className="tabular absolute -translate-x-1/2" style={{ left: `${POST_AT}%` }}>{POST_AT}</span>
        <span className="absolute right-0">Post</span>
      </div>
    </div>
  );
}

function FixReport<C extends ScoreCardClip>({
  clip,
  score,
  fixes,
  autoCount,
  autoPoints,
  onClipChange,
}: {
  clip: C;
  score: number;
  fixes: ScoreFix[];
  autoCount: number;
  autoPoints: number;
  onClipChange: (clip: C) => void;
}) {
  const [result, setResult] = useState<AutopolishResult<C> | null>(null);
  const { user } = useSession();
  const client = useQueryClient();
  const invalidate = [["clip"], ["clips"], ["caption-layout"], ["post-pack"]];
  const undo = useApiMutation<void, UndoPolishResult<C>>(
    () => api.post<UndoPolishResult<C>>(`/clips/${clip.id}/autopolish/undo`, {}),
    { invalidate, silentError: true },
  );
  const [undoTriedOn, setUndoTriedOn] = useState<string | undefined>(undefined);
  const undoFailed = undoFailureStands(undo.isError, undoTriedOn, clip.updated_at);
  const undoCode = undoFailed && undo.error instanceof ApiError ? undo.error.code : undefined;
  const showUndo = canUndoPolish(clip.can_undo_polish, undoCode);

  function undoPolish() {
    polish.reset();
    setUndoTriedOn(clip.updated_at);
    undo.mutate(undefined, {
      onSuccess: ({ clip: restored }) => {
        setResult(null);
        onClipChange(restored);
      },
      onError: (error) => {
        if (error instanceof ApiError && !canUndoPolish(true, error.code)) {
          setResult(null);
          for (const key of invalidate) void client.invalidateQueries({ queryKey: ["u", user.id, ...key] });
        }
      },
    });
  }

  const polish = useApiMutation<void, AutopolishResult<C>>(() => api.post<AutopolishResult<C>>(`/clips/${clip.id}/autopolish`, {}), {
    invalidate,
    silentError: true,
    onSuccess: (r) => {
      undo.reset();
      setResult(r);
      if (r.applied && r.kept === "polished") onClipChange(r.clip);
    },
  });
  const canPolish = score < POST_AT && autoCount > 0;

  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby={`fixes-${clip.id}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 id={`fixes-${clip.id}`} className="text-[13px] font-semibold">
          {fixes.length > 0 ? "What to fix" : "Nothing to fix"}
        </h3>
        {canPolish && (
          <Button variant="primary" size="sm" disabled={undo.isPending} loading={polish.isPending} onClick={() => polish.mutate()}>
            <Wand2 /> Auto-polish
          </Button>
        )}
      </div>
      {canPolish && (
        <p className="mt-1 text-xs text-muted">
          Applies {autoCount} {autoCount === 1 ? "fix" : "fixes"} for about {formatGain(autoPoints)}, then keeps whichever version scores higher.
        </p>
      )}
      {fixes.length === 0 && <p className="mt-1 text-xs text-muted">No fixes left. Keep an eye on the weakest bar above if you want a few more points.</p>}

      {fixes.length > 0 && (
        <ol className="mt-3 space-y-2">
          {fixes.map((f) => (
            <li key={f.key} className="rounded-lg border border-border bg-surface-2/60 p-3">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[13px] font-medium">{f.title}</span>
                <span className="tabular shrink-0 rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-semibold text-success">{formatGain(f.gain)}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted">{f.detail}</p>
              {f.auto && (
                <p className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] text-accent-strong">
                  <Wand2 className="size-3" aria-hidden /> Auto-polish can do this
                </p>
              )}
            </li>
          ))}
        </ol>
      )}

      <div role="status" aria-live="polite">
        {undo.isSuccess && !clip.can_undo_polish && (
          <div className="mt-3 text-xs text-success">
            <p>Auto-polish undone.</p>
            {undo.data && undo.data.changes.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                {undo.data.changes.map((line, i) => (
                  <li key={`${i}-${line}`}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {result && <PolishResult result={result} onDismiss={() => setResult(null)} />}
      </div>
      {showUndo && (
        <Button type="button" variant="secondary" size="sm" className="mt-3"
          disabled={polish.isPending} loading={undo.isPending} onClick={undoPolish}>
          <Undo2 /> Undo Auto-polish
        </Button>
      )}
      {undoFailed && (
        <p role="alert" className="mt-2 text-xs text-danger">{errorMessage(undo.error)}</p>
      )}
      {polish.isError && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-danger">{errorMessage(polish.error)}</p>
            <p className="mt-0.5 text-muted">Your clip was not changed.</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => polish.mutate()}>
            <RotateCw /> Retry
          </Button>
        </div>
      )}
    </section>
  );
}

function PolishResult<C>({ result, onDismiss }: { result: AutopolishResult<C>; onDismiss: () => void }) {
  const improved = result.applied && result.kept === "polished";
  return (
    <div className={cn("mt-3 rounded-lg border p-3 text-xs", improved ? "border-success/30 bg-success/10" : "border-border bg-surface-2/60")}>
      <div className="flex items-start justify-between gap-3">
        <p className={cn("tabular text-[13px] font-semibold", improved && "text-success")}>{autopolishHeadline(result)}</p>
        <button type="button" onClick={onDismiss} className="-m-1 rounded p-1 text-subtle hover:text-foreground" aria-label="Dismiss result">
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      {result.applied && result.kept === "original" && <p className="mt-1 text-muted">The polished version did not score higher, so your original clip was put back exactly as it was.</p>}
      {result.changes.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-muted">
          {result.changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Older backends send tips instead of fixes. */
function LegacyTips({ tips }: { tips: string[] }) {
  return (
    <section className="mt-6 border-t border-border pt-4">
      <h3 className="text-[13px] font-semibold">To score higher</h3>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

function RatingRow({ clipId, initial }: { clipId: string; initial: RatingValue | null }) {
  const [rating, setRating] = useState<RatingValue | null>(initial);
  const [lastTried, setLastTried] = useState<RatingValue | null>(null);
  const rate = useApiMutation<RatingValue | null, RatingResult>(
    (next) => (next ? api.post<RatingResult>(`/clips/${clipId}/rating`, { rating: next }) : api.del<RatingResult>(`/clips/${clipId}/rating`)),
    { invalidate: [["clip"], ["clips"]], silentError: true },
  );
  const press = (value: RatingValue) => {
    const next = nextRating(rating, value);
    setLastTried(value);
    rate.mutate(next, { onSuccess: () => setRating(next) });
  };
  const options: { value: RatingValue; label: string; Icon: typeof ThumbsUp }[] = [
    { value: "good", label: "Good for my page", Icon: ThumbsUp },
    { value: "bad", label: "Not for me", Icon: ThumbsDown },
  ];

  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby={`rate-${clipId}`}>
      <h3 id={`rate-${clipId}`} className="text-[13px] font-semibold">Teach it your taste</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {options.map(({ value, label, Icon }) => {
          const on = rating === value;
          return (
            <Button key={value} variant={on ? "outline" : "secondary"} size="sm" aria-pressed={on} disabled={rate.isPending} onClick={() => press(value)} className={cn(on && "border-foreground/70 bg-surface-3")}>
              <Icon className={cn(on && "fill-current")} aria-hidden />
              {label}
            </Button>
          );
        })}
      </div>
      <div role="status" aria-live="polite" className="mt-2 min-h-4 text-xs text-muted">
        {rate.isSuccess && rate.data.ok && (rating === "good" ? "Saved as good for your page." : rating === "bad" ? "Saved as not for you." : "Rating removed.")}
      </div>
      {rate.isError && (
        <div role="alert" className="flex items-center justify-between gap-2 text-xs text-danger">
          <span>{errorMessage(rate.error)}</span>
          {lastTried && (
            <Button variant="ghost" size="sm" onClick={() => press(lastTried)}>
              <RotateCw /> Retry
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
