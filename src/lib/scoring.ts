/**
 * Score v2 helpers: types written by hand from the pro-suite contract (api-types.ts is regenerated later by the lead)
 * plus pure functions the ScoreCard uses. No React, no network, so everything here is unit-tested.
 */

export type Verdict = "post" | "fix" | "skip";

/** Verdict cut-offs on the 0-100 scale. Must match the backend (`post` >= 75, `fix` 45-74, `skip` < 45). */
export const POST_AT = 75;
export const FIX_AT = 45;

export type ScorePart = { key: string; label: string; value: number; note: string };

/** One of the weighted parts of the 0-100 score. `value` is 0-10, `points` is out of `weight`, and the weights sum to 100. */
export type ScoreBreakdownPart = { key: string; label: string; value: number; weight: number; points: number; note: string };

export type ScoreFix = { key: string; title: string; detail: string; auto: boolean; gain: number };

export type ScoreTaste = { active: boolean; ratings: number; adjustment: number; note: string };

/**
 * The `viral` object on a clip. The 1-10 fields exist on every backend; the v2 fields are typed optional so the card
 * still renders (from `score * 10`) while an older backend is deployed.
 */
export type ScoreViral = {
  score: number;
  label: string;
  reels?: number;
  shorts?: number;
  parts: ScorePart[];
  tips: string[];
  /** The weighted parts behind `score100`. Absent or empty on an older backend; `parts` is the legacy list. */
  breakdown?: ScoreBreakdownPart[] | null;
  /** The owner's rating of this clip, if any. */
  my_rating?: RatingValue | null;
  score100?: number;
  verdict?: Verdict;
  verdict_label?: string;
  fixes?: ScoreFix[];
  taste?: ScoreTaste | null;
};

export type RatingValue = "good" | "bad";

export type RatingResult = { ok: boolean; ratings_total: number; taste_active: boolean };

export type AutopolishResult<C> = {
  applied: boolean;
  kept: "polished" | "original";
  before: number;
  after: number;
  changes: string[];
  clip: C;
};

/** Number of ratings before the score starts adapting to the owner's taste. */
export const TASTE_MIN_RATINGS = 3;

/** Colour tokens are the project's existing Tailwind tokens. Written out in full so Tailwind can see them. */
export type VerdictMeta = {
  label: string;
  /** Imperative one-word action shown on the chip. */
  chip: string;
  tone: "success" | "warning" | "danger";
  text: string;
  bar: string;
  chipClass: string;
};

const VERDICTS: Record<Verdict, VerdictMeta> = {
  post: { label: "Ready to post", chip: "Post", tone: "success", text: "text-success", bar: "bg-success", chipClass: "border-success/30 bg-success/10 text-success" },
  fix: { label: "Fix a few things first", chip: "Fix", tone: "warning", text: "text-warning", bar: "bg-warning", chipClass: "border-warning/30 bg-warning/10 text-warning" },
  skip: { label: "Not worth posting yet", chip: "Skip", tone: "danger", text: "text-danger", bar: "bg-danger", chipClass: "border-danger/30 bg-danger/10 text-danger" },
};

export function verdictMeta(verdict: Verdict): VerdictMeta {
  return VERDICTS[verdict];
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** 0-100 integer. Falls back to the 1-10 score when the backend has not sent `score100`. */
export function resolveScore100(viral: Pick<ScoreViral, "score" | "score100">): number {
  const raw = typeof viral.score100 === "number" && Number.isFinite(viral.score100) ? viral.score100 : viral.score * 10;
  return clamp(Math.round(raw), 0, 100);
}

export function verdictFor(score100: number): Verdict {
  if (score100 >= POST_AT) return "post";
  if (score100 >= FIX_AT) return "fix";
  return "skip";
}

/** The backend's verdict wins when present; otherwise derive it from the score. */
export function resolveVerdict(viral: Pick<ScoreViral, "score" | "score100" | "verdict">): Verdict {
  return viral.verdict === "post" || viral.verdict === "fix" || viral.verdict === "skip" ? viral.verdict : verdictFor(resolveScore100(viral));
}

/** Fixes ordered by gain (largest first). Ties keep auto-fixable ones first, then the backend order. Does not mutate. */
export function sortFixes(fixes: readonly ScoreFix[] | null | undefined): ScoreFix[] {
  return (fixes ?? [])
    .map((f, i) => ({ f, i }))
    .sort((a, b) => b.f.gain - a.f.gain || Number(b.f.auto) - Number(a.f.auto) || a.i - b.i)
    .map((x) => x.f);
}

/** "+8 pts", "+1 pt". Gains are whole points; anything below one point is shown as "+1 pt" rather than "+0". */
export function formatGain(gain: number): string {
  const n = Math.max(1, Math.round(gain));
  return `+${n} ${n === 1 ? "pt" : "pts"}`;
}

/** Total points Auto-polish can win back, and how many fixes that is. */
export function autoFixSummary(fixes: readonly ScoreFix[] | null | undefined): { count: number; total: number; points: number } {
  const all = fixes ?? [];
  const auto = all.filter((f) => f.auto);
  return { count: auto.length, total: all.length, points: auto.reduce((sum, f) => sum + Math.max(0, Math.round(f.gain)), 0) };
}

/** "62 → 78 (+16)", "70 → 70 (no change)", "70 → 66 (-4)" (uses a real minus sign). */
export function formatDelta(before: number, after: number): string {
  const d = Math.round(after) - Math.round(before);
  const tail = d === 0 ? "no change" : d > 0 ? `+${d}` : `−${Math.abs(d)}`;
  return `${Math.round(before)} → ${Math.round(after)} (${tail})`;
}

/** Bar fill (0-100%) for a part scored 0-10. */
export function partPercent(value: number): number {
  return Math.round(clamp(value, 0, 10) * 10);
}

/** A part ready to draw. `weight` and `points` are only present for the weighted breakdown. */
export type DisplayPart = { key: string; label: string; value: number; note: string; weight?: number; points?: number };

/** The weighted breakdown when the backend sent one, otherwise the legacy parts. */
export function resolveParts(viral: Pick<ScoreViral, "parts" | "breakdown">): DisplayPart[] {
  if (viral.breakdown && viral.breakdown.length > 0) return viral.breakdown.map((b) => ({ key: b.key, label: b.label, value: b.value, note: b.note, weight: b.weight, points: b.points }));
  return viral.parts.map((p) => ({ key: p.key, label: p.label, value: p.value, note: p.note }));
}

/** "18/25": points earned out of the part's weight, whole numbers. Null for a legacy part. */
export function formatPartPoints(part: Pick<DisplayPart, "weight" | "points">): string | null {
  if (typeof part.weight !== "number" || typeof part.points !== "number") return null;
  const weight = Math.round(part.weight);
  return `${Math.round(clamp(part.points, 0, weight))}/${weight}`;
}

/** Same thresholds the older meter used, so the bars read consistently across the app. */
export function partTone(value: number): { text: string; bar: string } {
  if (value >= 8) return { text: "text-success", bar: "bg-success" };
  if (value >= 6.5) return { text: "text-accent-strong", bar: "bg-accent" };
  if (value >= 5) return { text: "text-warning", bar: "bg-warning" };
  return { text: "text-danger", bar: "bg-danger" };
}

/** "+3 pts", "−2 pts", "No change" for the taste adjustment (bounded to +-8 like the backend). */
export function formatAdjustment(adjustment: number): string {
  const n = Math.round(clamp(adjustment, -8, 8));
  if (n === 0) return "No change";
  return `${n > 0 ? "+" : "−"}${Math.abs(n)} ${Math.abs(n) === 1 ? "pt" : "pts"}`;
}

/** One line about taste, or null when the card has nothing to say. */
export function tasteLine(taste: ScoreTaste | null | undefined): string | null {
  if (!taste) return null;
  if (taste.active) return taste.note.trim() || null;
  const left = Math.max(0, TASTE_MIN_RATINGS - taste.ratings);
  if (left === 0) return null;
  return `Rate ${left} more ${left === 1 ? "clip" : "clips"} and this score starts to learn what you like.`;
}

/** Headline for an Auto-polish outcome. */
export function autopolishHeadline<C>(r: AutopolishResult<C>): string {
  if (!r.applied) return "Nothing to change";
  if (r.kept === "original") return "Your clip is unchanged";
  return `Score ${formatDelta(r.before, r.after)}`;
}

/** Next rating after a click: pressing the active one clears it. */
export function nextRating(current: RatingValue | null, clicked: RatingValue): RatingValue | null {
  return current === clicked ? null : clicked;
}

export type UndoPolishResult<C> = { undone: true; changes: string[]; clip: C };

export function canUndoPolish(available?: boolean, errorCode?: string): boolean {
  return available === true && errorCode !== "nothing_to_undo" && errorCode !== "polish_edited";
}

/** A refused undo only speaks for the version of the clip it was tried on: once the clip changes, the answer may differ. */
export function undoFailureStands(failed: boolean, triedOn: string | undefined, updatedAt: string | undefined): boolean {
  return failed && triedOn === updatedAt;
}
