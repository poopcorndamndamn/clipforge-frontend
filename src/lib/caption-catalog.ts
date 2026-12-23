"use client";

import { useMemo } from "react";
import { type CaptionStyleSpec, mergeCaptionCatalog } from "./captions";
import { useApiQuery } from "./session";

/**
 * The caption looks to offer: the server's `GET /api/caption-styles` layered over the local table. While the request is
 * loading, fails, or the server predates it, the local table is used as it is, so the picker never goes empty and
 * on-device use works offline.
 */
export function useCaptionCatalog(): { styles: CaptionStyleSpec[]; fromServer: boolean } {
  const q = useApiQuery<unknown>(["caption-styles"], "/caption-styles", { staleTime: 10 * 60_000, retry: false });
  return useMemo(() => ({ styles: mergeCaptionCatalog(q.data), fromServer: q.isSuccess }), [q.data, q.isSuccess]);
}
