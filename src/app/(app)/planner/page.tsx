"use client";

import { CalendarClock, Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ErrorState, PageHeader, Panel, SkeletonRows } from "@/components/app/page-bits";
import { externalHttpsUrl } from "@/components/app/safe-links";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { BadgeTone } from "@/lib/constants";

type Post = {
  id: string;
  clip_id: string;
  clip_title: string | null;
  platform: string;
  platform_label: string | null;
  caption: string;
  scheduled_at: string;
  status: "planned" | "reminded" | "posted" | "cancelled";
  upload_url: string | null;
};

const TONE: Record<Post["status"], BadgeTone> = { planned: "blue", reminded: "warning", posted: "success", cancelled: "neutral" };
const LABEL: Record<Post["status"], string> = { planned: "Planned", reminded: "Time to post", posted: "Posted", cancelled: "Cancelled" };

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function PlannerPage() {
  const q = useApiQuery<Post[]>(["posts"], "/posts", { refetchInterval: 30_000 });
  const mark = useApiMutation<string>((id) => api.patch(`/posts/${id}`, { status: "posted" }), { invalidate: [["posts"], ["notifications"]], success: "Marked as posted" });
  const del = useApiMutation<string>((id) => api.del(`/posts/${id}`), { invalidate: [["posts"]] });
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Caption copied");
    } catch {
      toast.error("Your browser blocked copying. Open the clip and copy the caption by hand.");
    }
  };

  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} title="Planner unavailable" />;
  const posts = q.data ?? [];
  const todo = posts.filter((p) => p.status === "planned" || p.status === "reminded");
  const done = posts.filter((p) => p.status === "posted" || p.status === "cancelled");

  return (
    <>
      <PageHeader title="Post planner" description="Plan when each clip goes out. Hilitr reminds you and opens the app to post from; it never posts for you." />
      {q.isLoading ? (
        <SkeletonRows />
      ) : posts.length === 0 ? (
        <Panel className="flex flex-col items-center gap-3 p-10 text-center">
          <CalendarClock className="size-8 text-subtle" />
          <p className="text-sm text-muted">Nothing planned yet. Open a clip, find “Post it” and press Plan it.</p>
        </Panel>
      ) : (
        <div className="space-y-6">
          {[
            ["To post", todo],
            ["Done", done],
          ].map(([title, list]) =>
            (list as Post[]).length === 0 ? null : (
              <section key={title as string}>
                <h2 className="mb-2 text-sm font-semibold">{title as string}</h2>
                <Panel>
                  <ul className="divide-y divide-border">
                    {(list as Post[]).map((p) => (
                      <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[13px]">
                            <span className="font-medium">{p.platform_label ?? p.platform}</span>
                            <Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge>
                            <span className="text-muted">{when(p.scheduled_at)}</span>
                          </div>
                          <Link href={`/editor/${p.clip_id}`} className="mt-0.5 block truncate text-sm underline-offset-2 hover:underline">
                            {p.clip_title ?? "Clip"}
                          </Link>
                          <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted">{p.caption}</p>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {p.status !== "posted" && p.status !== "cancelled" && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => copy(p.caption)}>
                                <Copy /> Copy
                              </Button>
                              {externalHttpsUrl(p.upload_url) && (
                                <Button asChild variant="secondary" size="sm">
                                  <a href={externalHttpsUrl(p.upload_url)!} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink /> Open
                                  </a>
                                </Button>
                              )}
                              <Button variant="primary" size="sm" loading={mark.isPending} onClick={() => mark.mutate(p.id)}>
                                <Check /> Posted
                              </Button>
                            </>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => del.mutate(p.id)} aria-label="Remove from the planner">
                            <Trash2 />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </section>
            ),
          )}
        </div>
      )}
    </>
  );
}
