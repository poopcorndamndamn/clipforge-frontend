"use client";

import { ScanLine } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { ASSET_STATUS } from "@/lib/constants";
import { assetTitle } from "@/lib/import-link";
import type { Asset } from "@/lib/types";
import { formatBytes, formatDuration, pluralize } from "@/lib/utils";
import { AssetThumb } from "./media-bits";

export function AssetCard({ asset, showProject }: { asset: Asset; showProject?: boolean }) {
  return (
    <Link
      href={`/media/${asset.id}`}
      className="group flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-lift transition-colors hover:border-border-strong hover:bg-surface-2/60"
    >
      <AssetThumb assetId={asset.id} hasThumbnail={asset.has_thumbnail} duration={asset.duration_s} />
      <div className="min-w-0 space-y-2 px-0.5">
        <div>
          <div className="truncate text-[13.5px] font-medium group-hover:text-accent-strong">{assetTitle(asset)}</div>
          <div className="truncate text-xs text-muted">{showProject && asset.project_name ? `${asset.project_name} · ` : ""}{asset.original_filename}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge map={ASSET_STATUS} value={asset.status} />
          {asset.clip_count > 0 && <span className="text-xs text-muted">{pluralize(asset.clip_count, "clip")}</span>}
        </div>
        <div className="tabular flex items-center justify-end text-[11.5px] text-subtle">
          <span className="flex shrink-0 items-center gap-1">
            <ScanLine className="size-3" /> {asset.width}×{asset.height} · {formatDuration(asset.duration_s)} · {formatBytes(asset.size_bytes)}
          </span>
        </div>
      </div>
    </Link>
  );
}
