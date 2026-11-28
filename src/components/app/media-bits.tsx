"use client";

import { AlertOctagon, CheckCircle2, Film, Lock, ShieldAlert, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn, formatDuration } from "@/lib/utils";
import { useSession } from "@/lib/session";
import type { Decision } from "@/lib/types";
import { labelForUse } from "@/lib/constants";

export function AssetThumb({
  assetId,
  hasThumbnail,
  accessState,
  duration,
  className,
}: {
  assetId: string;
  hasThumbnail: boolean;
  accessState?: string;
  duration?: number | null;
  className?: string;
}) {
  const { wid } = useSession();
  const [failed, setFailed] = useState(false);
  const blocked = accessState && accessState !== "active";
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-lg border border-border bg-surface-2", className)}>
      {hasThumbnail && !failed && !blocked ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/workspaces/${wid}/media/${assetId}/thumbnail`} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <div className="checker grid size-full place-items-center">
          {blocked ? <Lock className="size-6 text-danger" /> : <Film className="size-6 text-subtle" />}
        </div>
      )}
      {blocked && (
        <div className="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-[1px]">
          <Badge tone="danger" dot>
            {accessState === "suspended" ? "Suspended" : "Revoked"}
          </Badge>
        </div>
      )}
      {duration != null && !blocked && (
        <span className="tabular absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white">{formatDuration(duration)}</span>
      )}
    </div>
  );
}

/** Human-readable rights decision with each rule that blocked or warned. */
export function DecisionPanel({ decision, compact, className }: { decision: Decision | undefined; compact?: boolean; className?: string }) {
  if (!decision) return null;
  const ok = decision.allowed;
  return (
    <div className={cn("rounded-xl border p-3.5", ok ? "border-success/25 bg-success/[0.06]" : "border-danger/30 bg-danger/[0.06]", className)} role="status" aria-live="polite">
      <div className="flex items-start gap-2.5">
        {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" />}
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium">
            {ok ? "Cleared by licence" : "Blocked by rights check"}
            {decision.licence_reference && <span className="ml-1.5 font-mono text-xs font-normal text-muted">{decision.licence_reference}</span>}
          </div>
          {!compact && (
            <div className="mt-0.5 text-xs text-muted">
              {labelForUse(String(decision.context?.use ?? ""))} · {String(decision.context?.territory ?? "WORLDWIDE")}
            </div>
          )}
          {decision.violations.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {decision.violations.map((v) => (
                <li key={v.code + v.message} className="flex gap-2 text-[13px]">
                  <AlertOctagon className="mt-0.5 size-3.5 shrink-0 text-danger" />
                  <span>{v.message}</span>
                </li>
              ))}
            </ul>
          )}
          {decision.warnings.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {decision.warnings.map((v) => (
                <li key={v.code + v.message} className="flex gap-2 text-[13px] text-muted">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  <span>{v.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
