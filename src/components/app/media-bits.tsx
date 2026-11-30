"use client";

import { Film } from "lucide-react";
import { useState } from "react";
import { cn, formatDuration } from "@/lib/utils";

export function AssetThumb({ assetId, hasThumbnail, duration, className }: { assetId: string; hasThumbnail: boolean; duration?: number | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-lg border border-border bg-surface-2", className)}>
      {hasThumbnail && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${assetId}/thumbnail`} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <div className="checker grid size-full place-items-center">
          <Film className="size-6 text-subtle" />
        </div>
      )}
      {duration != null && <span className="tabular absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white">{formatDuration(duration)}</span>}
    </div>
  );
}
