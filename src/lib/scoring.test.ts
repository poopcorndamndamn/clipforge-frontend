import { describe, expect, it } from "vitest";
import {
  autoFixSummary,
  canUndoPolish,
  autopolishHeadline,
  formatAdjustment,
  formatDelta,
  formatGain,
  formatPartPoints,
  nextRating,
  partPercent,
  partTone,
  resolveParts,
  resolveScore100,
  resolveVerdict,
  sortFixes,
  tasteLine,
  undoFailureStands,
  verdictFor,
  verdictMeta,
  type ScoreFix,
} from "./scoring";

const fix = (key: string, gain: number, auto = false): ScoreFix => ({ key, title: key, detail: "", auto, gain });

describe("verdicts", () => {
  it("uses the contract thresholds", () => {
    expect(verdictFor(100)).toBe("post");
    expect(verdictFor(75)).toBe("post");
    expect(verdictFor(74)).toBe("fix");
    expect(verdictFor(45)).toBe("fix");
    expect(verdictFor(44)).toBe("skip");
    expect(verdictFor(0)).toBe("skip");
  });
  it("prefers the backend verdict, else derives it", () => {
    expect(resolveVerdict({ score: 9, score100: 90, verdict: "skip" })).toBe("skip");
    expect(resolveVerdict({ score: 6.2 })).toBe("fix");
    expect(resolveVerdict({ score: 8, score100: 81 })).toBe("post");
  });
  it("gives every verdict a label, a word and a distinct colour token", () => {
    const metas = (["post", "fix", "skip"] as const).map(verdictMeta);
    expect(metas.map((m) => m.chip)).toEqual(["Post", "Fix", "Skip"]);
    expect(new Set(metas.map((m) => m.text)).size).toBe(3);
    expect(metas.map((m) => m.tone)).toEqual(["success", "warning", "danger"]);
    expect(verdictMeta("post").label).toBe("Ready to post");
  });
});

describe("score100", () => {
  it("uses score100 when present and clamps it", () => {
    expect(resolveScore100({ score: 5, score100: 82.4 })).toBe(82);
    expect(resolveScore100({ score: 5, score100: 140 })).toBe(100);
    expect(resolveScore100({ score: 5, score100: -3 })).toBe(0);
  });
  it("falls back to score * 10 for an older backend", () => {
    expect(resolveScore100({ score: 7.4 })).toBe(74);
    expect(resolveScore100({ score: 7.4, score100: Number.NaN })).toBe(74);
  });
});

describe("fixes", () => {
  it("orders by gain, then auto-fixable first, then backend order, without mutating", () => {
    const input = [fix("a", 3), fix("b", 8), fix("c", 3, true), fix("d", 3), fix("e", 12)];
    const snapshot = input.map((f) => f.key).join();
    expect(sortFixes(input).map((f) => f.key)).toEqual(["e", "b", "c", "a", "d"]);
    expect(input.map((f) => f.key).join()).toBe(snapshot);
  });
  it("handles missing fixes", () => {
    expect(sortFixes(undefined)).toEqual([]);
    expect(sortFixes(null)).toEqual([]);
  });
  it("formats gains as whole points", () => {
    expect(formatGain(8)).toBe("+8 pts");
    expect(formatGain(1)).toBe("+1 pt");
    expect(formatGain(0.2)).toBe("+1 pt");
    expect(formatGain(4.6)).toBe("+5 pts");
  });
  it("sums only the auto fixes", () => {
    expect(autoFixSummary([fix("a", 6, true), fix("b", 9), fix("c", 4, true)])).toEqual({ count: 2, total: 3, points: 10 });
    expect(autoFixSummary(undefined)).toEqual({ count: 0, total: 0, points: 0 });
  });
});

describe("formatting", () => {
  it("shows before and after with a real minus sign", () => {
    expect(formatDelta(62, 78)).toBe("62 → 78 (+16)");
    expect(formatDelta(70, 70)).toBe("70 → 70 (no change)");
    expect(formatDelta(70, 66)).toBe("70 → 66 (−4)");
  });
  it("formats the taste adjustment and bounds it to +-8", () => {
    expect(formatAdjustment(3)).toBe("+3 pts");
    expect(formatAdjustment(-1)).toBe("−1 pt");
    expect(formatAdjustment(0)).toBe("No change");
    expect(formatAdjustment(0.2)).toBe("No change");
    expect(formatAdjustment(20)).toBe("+8 pts");
    expect(formatAdjustment(-20)).toBe("−8 pts");
  });
  it("maps part values to bar width and colour", () => {
    expect(partPercent(7.5)).toBe(75);
    expect(partPercent(12)).toBe(100);
    expect(partPercent(-1)).toBe(0);
    expect(partTone(8.5).bar).toBe("bg-success");
    expect(partTone(7).bar).toBe("bg-accent");
    expect(partTone(5.5).bar).toBe("bg-warning");
    expect(partTone(2).bar).toBe("bg-danger");
  });
});

describe("taste and rating", () => {
  it("returns the note when taste is active", () => {
    expect(tasteLine({ active: true, ratings: 6, adjustment: 4, note: "  Looks like your good clips.  " })).toBe("Looks like your good clips.");
  });
  it("nudges to rate more when inactive, counting down to three", () => {
    expect(tasteLine({ active: false, ratings: 0, adjustment: 0, note: "" })).toMatch(/Rate 3 more clips/);
    expect(tasteLine({ active: false, ratings: 2, adjustment: 0, note: "" })).toMatch(/Rate 1 more clip /);
  });
  it("says nothing without taste data", () => {
    expect(tasteLine(null)).toBeNull();
    expect(tasteLine(undefined)).toBeNull();
    expect(tasteLine({ active: true, ratings: 5, adjustment: 0, note: "  " })).toBeNull();
  });
  it("pressing the active rating clears it", () => {
    expect(nextRating(null, "good")).toBe("good");
    expect(nextRating("good", "good")).toBeNull();
    expect(nextRating("good", "bad")).toBe("bad");
  });
});

describe("autopolish headline", () => {
  const base = { before: 60, after: 74, changes: ["Captions turned on"], clip: {} };
  it("covers polished, original and not-applied", () => {
    expect(autopolishHeadline({ ...base, applied: true, kept: "polished" })).toBe("Score 60 → 74 (+14)");
    expect(autopolishHeadline({ ...base, applied: true, kept: "original" })).toBe("Your clip is unchanged");
    expect(autopolishHeadline({ ...base, applied: false, kept: "original" })).toBe("Nothing to change");
  });
});

describe("weighted breakdown", () => {
  const legacy = [{ key: "pace", label: "Pace", value: 6, note: "ok" }];
  const breakdown = [
    { key: "hook", label: "Hook", value: 7.2, weight: 25, points: 18, note: "strong open" },
    { key: "retention", label: "Retention", value: 5, weight: 20, points: 10, note: "slow middle" },
  ];
  it("draws the weighted breakdown when present", () => {
    const parts = resolveParts({ parts: legacy, breakdown });
    expect(parts.map((p) => p.key)).toEqual(["hook", "retention"]);
    expect(parts[0]).toMatchObject({ weight: 25, points: 18, note: "strong open" });
  });
  it("falls back to the legacy parts when breakdown is empty, null or missing", () => {
    for (const b of [[], null, undefined]) {
      const parts = resolveParts({ parts: legacy, breakdown: b });
      expect(parts).toEqual([{ key: "pace", label: "Pace", value: 6, note: "ok" }]);
    }
  });
  it("formats points out of weight, and nothing for a legacy part", () => {
    expect(formatPartPoints({ weight: 25, points: 18 })).toBe("18/25");
    expect(formatPartPoints({ weight: 25, points: 17.6 })).toBe("18/25");
    expect(formatPartPoints({ weight: 10, points: 14 })).toBe("10/10");
    expect(formatPartPoints({ weight: 10, points: -2 })).toBe("0/10");
    expect(formatPartPoints({})).toBeNull();
  });
});

describe("Auto-polish undo", () => {
  it("requires the server flag, including after reloading a polished clip", () => {
    expect(canUndoPolish()).toBe(false);
    expect(canUndoPolish(false)).toBe(false);
    expect(canUndoPolish(true)).toBe(true);
  });

  it("blocks stale undo records but allows retry after temporary errors", () => {
    expect(canUndoPolish(true, "nothing_to_undo")).toBe(false);
    expect(canUndoPolish(true, "polish_edited")).toBe(false);
    expect(canUndoPolish(true, "http_error")).toBe(true);
  });

  it("forgets a refusal once the clip has changed, so a new Auto-polish can be undone", () => {
    expect(undoFailureStands(true, "10:00", "10:00")).toBe(true);
    expect(undoFailureStands(true, "10:00", "10:05")).toBe(false);
    expect(undoFailureStands(false, undefined, undefined)).toBe(false);
  });
});
