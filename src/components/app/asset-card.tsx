"use client";

import { FileText, Lock, ScanLine } from "lucide-react";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ASSET_STATUS, sourceLabel } from "@/lib/constants";
import type { Asset } from "@/lib/types";
import { formatBytes, formatDuration, pluralize } from "@/lib/utils";
import { AssetThumb } from "./media-bits";

export function AssetCard({ asset, showProject }: { asset: Asset; showProject?: boolean }) {
  const blocked = asset.access_state !== "active";
  return (
    <Link
      href={`/media/${asset.id}`}
      className="group flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-lift transition-colors hover:border-border-strong hover:bg-surface-2/60"
    >
      <AssetThumb assetId={asset.id} hasThumbnail={asset.has_thumbnail} accessState={asset.access_state} duration={asset.duration_s} />
      <div className="min-w-0 space-y-2 px-0.5">
        <div>
          <div className="truncate text-[13.5px] font-medium group-hover:text-accent-strong">{asset.title}</div>
          <div className="truncate text-xs text-muted">{showProject && asset.project_name ? `${asset.project_name} · ` : ""}{asset.original_filename}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge map={ASSET_STATUS} value={asset.status} />
          {asset.licence_count === 0 ? (
            <Badge tone="warning">No rights record</Badge>
          ) : blocked ? (
            <Badge tone="danger">
              <Lock className="size-3" /> {asset.access_state}
            </Badge>
          ) : (
            <Badge tone="neutral">
              <FileText className="size-3" /> {pluralize(asset.licence_count, "licence")}
            </Badge>
          )}
        </div>
        <div className="tabular flex items-center justify-between text-[11.5px] text-subtle">
          <span className="truncate">{sourceLabel(asset.source_type)}</span>
          <span className="flex shrink-0 items-center gap-1">
            <ScanLine className="size-3" /> {asset.width}×{asset.height} · {formatDuration(asset.duration_s)} · {formatBytes(asset.size_bytes)}
          </span>
        </div>
      </div>
    </Link>
  );
}
