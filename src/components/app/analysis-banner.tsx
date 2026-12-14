"use client";

import { CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { useLocalWork } from "@/lib/local/work";
import { formatDuration } from "@/lib/utils";

/**
 * The first thing on a video's page after it is imported on this device: it says what is happening, and the moment the clips are
 * found it says so, with a button that jumps to them. The small card in the sidebar shows the same job, but this is the one that
 * cannot be missed. It disappears when dismissed.
 */
export function AnalysisBanner({ assetId, onReview }: { assetId: string; onReview: () => void }) {
  const { tasks, cancel, dismiss } = useLocalWork();
  const task = tasks.find((t) => t.id === `analyze:${assetId}`);
  if (!task) return null;

  const running = task.stage !== "done" && task.stage !== "error";
  const found = task.clips;
  const ready = found !== undefined;

  if (task.stage === "error") {
    return (
      <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-4">
        <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">The analysis stopped</p>
          <p className="mt-0.5 text-[13px] text-muted">{task.error ?? "Something went wrong."} Press “Analyse on this device” to try again.</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => dismiss(task.id)}>
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div role="status" aria-live="polite" className="mb-5 rounded-2xl border border-border-strong bg-surface p-4" data-testid="analysis-banner">
      <div className="flex items-start gap-3">
        {ready ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" /> : <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-accent-strong" />}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold tracking-[-0.01em]">
            {ready ? (found === 0 ? "Analysis finished. No clip stood out." : `${found} clip${found === 1 ? " is" : "s are"} ready`) : "Finding your best clips…"}
          </p>
          <p className="mt-0.5 text-[13px] text-muted">
            {ready
              ? running
                ? `You can preview them now. ${task.detail}.`
                : "Preview them below, then edit and render the ones you like."
              : `${task.detail}${task.etaS != null && task.etaS > 3 ? ` · about ${formatDuration(task.etaS)} left` : ""}`}
          </p>
          {running && <Progress value={task.fraction} tone="accent" className="mt-3 h-1" label="Analysis progress" />}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {ready && found > 0 && (
            <Button variant="primary" size="sm" onClick={onReview}>
              Review clips
            </Button>
          )}
          {running ? (
            <Button variant="ghost" size="sm" onClick={() => cancel(task.id)}>
              Cancel
            </Button>
          ) : (
            <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => dismiss(task.id)}>
              <X className="size-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
