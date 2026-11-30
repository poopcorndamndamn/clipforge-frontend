"use client";

import { CheckCircle2, Cpu, Loader2, X, XCircle } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { type LocalTask, useLocalWork } from "@/lib/local/work";
import { cn, formatDuration } from "@/lib/utils";

/** Jobs running on this device's GPU/CPU. Shown in the sidebar so progress is visible from every page. */
export function LocalWorkIndicator() {
  const { tasks, cancel, dismiss } = useLocalWork();
  if (!tasks.length) return null;
  return (
    <div className="space-y-2" aria-label="Work on this device">
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} onCancel={() => cancel(t.id)} onDismiss={() => dismiss(t.id)} />
      ))}
    </div>
  );
}

function TaskCard({ task, onCancel, onDismiss }: { task: LocalTask; onCancel: () => void; onDismiss: () => void }) {
  const running = task.stage !== "done" && task.stage !== "error";
  const body = (
    <>
      <div className="flex items-center gap-2 text-xs">
        {task.stage === "done" ? (
          <CheckCircle2 className="size-3.5 shrink-0 text-success" />
        ) : task.stage === "error" ? (
          <XCircle className="size-3.5 shrink-0 text-danger" />
        ) : (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-accent-strong" />
        )}
        <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
        <Cpu className="size-3 shrink-0 text-subtle" aria-label="Running on this device" />
      </div>
      <div className={cn("mt-1 line-clamp-2 text-[11px]", task.stage === "error" ? "text-danger" : "text-muted")}>
        {task.stage === "error" ? task.error : task.detail}
        {running && task.etaS != null && task.etaS > 3 && ` · about ${formatDuration(task.etaS)} left`}
      </div>
      {running && task.stage !== "starting" && <Progress value={task.fraction} tone="accent" className="mt-2 h-1" label={`${task.kind} progress`} />}
    </>
  );
  return (
    <div className="relative rounded-xl border border-border bg-surface-2/60 p-3">
      {task.href ? (
        <Link href={task.href} className="block pr-6">
          {body}
        </Link>
      ) : (
        <div className="pr-6">{body}</div>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute right-1.5 top-1.5 size-6"
        aria-label={running ? `Cancel ${task.title}` : `Dismiss ${task.title}`}
        onClick={running ? onCancel : onDismiss}
      >
        <X className="size-3.5" />
      </Button>
    </div>
  );
}
