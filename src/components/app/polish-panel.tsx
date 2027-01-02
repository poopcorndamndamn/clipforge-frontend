"use client";

import { Copy, ExternalLink, Flame, Scissors, Undo2, Wand2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page-bits";
import { externalHttpsUrl } from "@/components/app/safe-links";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { Clip } from "@/lib/types";
import { cn } from "@/lib/utils";

type PostPack = {
  hooks: string[];
  duration_s: number;
  platforms: Record<string, { label: string; caption: string; hashtags: string[]; limit: number; chars: number; upload_url: string }>;
};

function Row({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-3 text-[13px]">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

/** Tighten the clip (cut dead air, fillers, repeats; bleep curse words) and write its hook. Cuts are applied when the clip is rendered. */
export function PolishPanel({ clip, onChanged }: { clip: Clip; onChanged: (c: Clip) => void }) {
  const [fillers, setFillers] = useState(true);
  const [stutters, setStutters] = useState(true);
  const [pauses, setPauses] = useState(true);
  const [censor, setCensor] = useState(false);
  const pack = useApiQuery<PostPack>(["post-pack", clip.id, clip.title], `/clips/${clip.id}/post-pack`);
  const tighten = useApiMutation<void, Clip>(() => api.post<Clip>(`/clips/${clip.id}/cleanup`, { fillers, stutters, pauses, censor }), {
    success: (c) => c.edits?.notes?.[0] ?? "Done",
    invalidate: [["clip"], ["caption-layout"], ["post-pack"]],
    onSuccess: onChanged,
  });
  const undo = useApiMutation<void, Clip>(() => api.del<Clip>(`/clips/${clip.id}/cleanup`), { success: "Back to the full clip", invalidate: [["clip"], ["caption-layout"], ["post-pack"]], onSuccess: onChanged });
  const hook = useApiMutation<string | undefined, Clip>((text) => api.post<Clip>(`/clips/${clip.id}/hook`, text ? { text } : {}), {
    success: "Hook set as the title card",
    invalidate: [["clip"], ["post-pack"]],
    onSuccess: onChanged,
  });
  const edits = clip.edits;
  const tightened = !!edits && (edits.cuts.length > 0 || edits.bleeps.length > 0 || edits.mask);

  return (
    <Panel className="p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Flame className="size-4 text-accent-strong" /> Make it hit
      </h2>
      <p className="mb-4 text-xs text-muted">Short videos win on pace and the first three seconds. Cut the slack, open on your strongest line.</p>

      <div className="space-y-3">
        <Row label="Filler words" hint={"“um”, “uh”, “er”"} checked={fillers} onChange={setFillers} />
        <Row label="Repeated words" hint={"“the the”, “I I”"} checked={stutters} onChange={setStutters} />
        <Row label="Long pauses" hint="Shortens silences over about half a second" checked={pauses} onChange={setPauses} />
        <Row label="Bleep curse words" hint="A bleep on the sound and stars in the captions" checked={censor} onChange={setCensor} />
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="primary" size="sm" className="flex-1" loading={tighten.isPending} onClick={() => tighten.mutate()}>
          <Scissors /> Tighten clip
        </Button>
        {tightened && (
          <Button variant="ghost" size="sm" loading={undo.isPending} onClick={() => undo.mutate()}>
            <Undo2 /> Undo
          </Button>
        )}
      </div>
      {edits && edits.notes.length > 0 && (
        <div className="mt-3 space-y-1 rounded-lg border border-border bg-surface-2/60 p-3 text-xs text-muted">
          {edits.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          {tightened && <p className="text-subtle">Applied when you render. The preview skips the cuts.</p>}
        </div>
      )}

      <div className="mt-5 border-t border-border pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] font-medium">Opening hook</span>
          <Button variant="secondary" size="sm" loading={hook.isPending} onClick={() => hook.mutate(undefined)}>
            <Wand2 /> Use the best line
          </Button>
        </div>
        <ul className="space-y-1.5">
          {(pack.data?.hooks ?? []).map((h) => (
            <li key={h}>
              <button type="button" onClick={() => hook.mutate(h)} className={cn("w-full rounded-md border border-border px-2.5 py-1.5 text-left text-xs hover:bg-surface-2", h === clip.title && "border-accent bg-surface-2")}>
                {h}
              </button>
            </li>
          ))}
          {pack.data && pack.data.hooks.length === 0 && <li className="text-xs text-muted">No speech in this clip to take a hook from.</li>}
        </ul>
      </div>
    </Panel>
  );
}

const WHEN_DEFAULT = () => {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  d.setHours(18);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Ready-to-post text for every platform, with a link to each platform's own upload page and a planner reminder. Hilitr never posts for you. */
export function PostPackPanel({ clip }: { clip: Clip }) {
  const pack = useApiQuery<PostPack>(["post-pack", clip.id, clip.title], `/clips/${clip.id}/post-pack`);
  const [platform, setPlatform] = useState("tiktok");
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [when, setWhen] = useState(WHEN_DEFAULT);
  const plan = useApiMutation<void, unknown>(
    () => api.post("/posts", { clip_id: clip.id, platform, caption: edited[platform] ?? pack.data?.platforms[platform]?.caption ?? "", scheduled_at: new Date(when).toISOString() }),
    { success: "Planned. You will get a reminder when it is time to post.", invalidate: [["posts"]] },
  );
  const p = pack.data?.platforms[platform];
  const text = edited[platform] ?? p?.caption ?? "";
  const openUrl = platform === "x" ? `https://x.com/intent/post?text=${encodeURIComponent(text)}` : externalHttpsUrl(p?.upload_url);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Caption copied");
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it by hand.");
    }
  };

  return (
    <Panel className="p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Copy className="size-4 text-accent-strong" /> Post it
      </h2>
      <p className="mb-3 text-xs text-muted">Caption and hashtags written from what the clip says. You post it yourself from each app.</p>
      {!pack.data && <p className="text-xs text-muted">Writing…</p>}
      {pack.data && (
        <>
          <Tabs value={platform} onValueChange={setPlatform}>
            <TabsList className="mb-3">
              {Object.entries(pack.data.platforms).map(([key, v]) => (
                <TabsTrigger key={key} value={key} className="h-7 px-2.5 text-xs">
                  {v.label.replace(" Reels", "").replace(" Shorts", "")}
                </TabsTrigger>
              ))}
            </TabsList>
            {/* One panel per tab, so every tab points at something real. Only the chosen one is filled in. */}
            {Object.keys(pack.data.platforms).map((key) => (
              <TabsContent key={key} value={key} className="pt-0">
                <Textarea value={text} rows={6} onChange={(e) => setEdited((m) => ({ ...m, [platform]: e.target.value }))} aria-label={`${p?.label ?? "Platform"} caption`} className="text-[13px]" />
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <Badge tone={p && text.length > p.limit ? "danger" : "neutral"}>
                    {text.length}/{p?.limit}
                  </Badge>
                  <span className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={copy}>
                      <Copy /> Copy
                    </Button>
                    {p && openUrl && (
                      <Button asChild variant="secondary" size="sm">
                        <a href={openUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink /> Open {p.label.split(" ")[0]}
                        </a>
                      </Button>
                    )}
                  </span>
                </div>
                <div className="mt-4 flex items-end gap-2 border-t border-border pt-3">
                  <label className="flex-1 text-xs text-muted">
                    Remind me to post on {p?.label}
                    <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-border bg-surface-2 px-2 text-[13px] text-foreground" />
                  </label>
                  <Button variant="primary" size="sm" loading={plan.isPending} disabled={!when} onClick={() => plan.mutate()}>
                    Plan it
                  </Button>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
    </Panel>
  );
}
