"use client";

import { Captions, Download, Plus, RotateCcw, Save, Scissors, Trash2, Merge } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Tooltip } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery } from "@/lib/session";
import type { Captions as CaptionTrack, Cue } from "@/lib/types";
import { cn, clamp, formatDuration } from "@/lib/utils";
import { EmptyState, Panel, PanelHeader } from "./page-bits";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Problems that would make the server reject the track (overlap, empty, reversed). Shown inline, before saving. */
function problems(cues: Cue[]): Map<number, string> {
  const out = new Map<number, string>();
  cues.forEach((c, i) => {
    if (!c.text.trim()) out.set(i, "Empty caption");
    else if (c.end <= c.start) out.set(i, "Must end after it starts");
    else if (c.text.length > 200) out.set(i, "Too long (200 max)");
    const next = cues[i + 1];
    if (next && c.end > next.start + 0.01 && !out.has(i)) out.set(i, "Overlaps the next caption");
  });
  return out;
}

export function CaptionEditor({
  clipId,
  clipStart,
  clipEnd,
  rangeKey,
  playhead,
  canEdit,
  onSeek,
  onCuesChange,
}: {
  clipId: string;
  clipStart: number;
  clipEnd: number;
  rangeKey: string;
  playhead: number;
  canEdit: boolean;
  onSeek: (t: number) => void;
  onCuesChange: (cues: Cue[]) => void;
}) {
  const q = useApiQuery<CaptionTrack>(["captions", clipId, rangeKey], `/clips/${clipId}/captions`);
  const [cues, setCues] = useState<Cue[]>([]);
  const [dirty, setDirty] = useState(false);

  // Take the server's track whenever it changes and the user has no unsaved edits.
  useEffect(() => {
    if (q.data && !dirty) setCues(q.data.cues);
  }, [q.data, dirty]);
  useEffect(() => onCuesChange(cues), [cues, onCuesChange]);

  const probs = useMemo(() => problems(cues), [cues]);
  const lineChars = q.data?.line_chars ?? 24;
  const edit = useCallback((next: Cue[]) => (setCues(next), setDirty(true)), []);
  const patch = (i: number, p: Partial<Cue>) => edit(cues.map((c, k) => (k === i ? { ...c, ...p } : c)));

  const save = useApiMutation<void, CaptionTrack>(() => api.put(`/clips/${clipId}/captions`, { cues: cues.map((c) => ({ start: r2(c.start), end: r2(c.end), text: c.text.trim(), words: c.words ?? undefined })) }), {
    success: "Captions saved",
    invalidate: [["captions", clipId], ["clip", clipId]],
    onSuccess: (d) => (setDirty(false), setCues(d.cues)),
  });
  const reset = useApiMutation<void, CaptionTrack>(() => api.del(`/clips/${clipId}/captions`), {
    success: "Captions regenerated from the transcript",
    invalidate: [["captions", clipId], ["clip", clipId]],
    onSuccess: (d) => (setDirty(false), setCues(d.cues)),
  });

  const addAtPlayhead = () => {
    const start = r2(clamp(playhead, clipStart, clipEnd - 0.5));
    const nextStart = cues.find((c) => c.start > start)?.start ?? clipEnd;
    const end = r2(Math.min(start + 3, nextStart, clipEnd));
    if (end - start < 0.3) return;
    edit([...cues, { start, end, text: "New caption" }].sort((a, b) => a.start - b.start));
  };
  const split = (i: number) => {
    const c = cues[i]!;
    if (playhead <= c.start + 0.3 || playhead >= c.end - 0.3) return;
    const words = c.text.split(" ");
    if (words.length < 2) return;
    // With real word timings, cut where the playhead is in the speech; otherwise estimate from the position in the cue.
    const timed = c.words && c.words.length === words.length ? c.words : null;
    const at = timed ? timed.findIndex((w) => w[0] >= playhead - 0.05) : Math.round(words.length * ((playhead - c.start) / (c.end - c.start)));
    const cut = Math.max(1, Math.min(words.length - 1, at === -1 ? words.length - 1 : at));
    edit([
      ...cues.slice(0, i),
      { start: c.start, end: r2(playhead), text: words.slice(0, cut).join(" "), words: timed?.slice(0, cut) },
      { start: r2(playhead), end: c.end, text: words.slice(cut).join(" "), words: timed?.slice(cut) },
      ...cues.slice(i + 1),
    ]);
  };
  const merge = (i: number) => {
    const a = cues[i]!;
    const b = cues[i + 1];
    if (!b) return;
    const joined = a.words && b.words ? [...a.words, ...b.words] : undefined;
    edit([...cues.slice(0, i), { start: a.start, end: b.end, text: `${a.text} ${b.text}`.trim(), words: joined }, ...cues.slice(i + 2)]);
  };

  return (
    <Panel>
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <Captions className="size-4 text-accent-strong" /> Subtitles
            {q.data?.custom || dirty ? <Badge tone="accent">Edited</Badge> : <Badge tone="neutral">Auto-generated</Badge>}
          </span>
        }
        description={`${cues.length} caption${cues.length === 1 ? "" : "s"} · max ~${lineChars} characters per line · changes apply only to this clip`}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <a href={`/api/clips/${clipId}/captions.srt`} download>
                <Download /> SRT
              </a>
            </Button>
            {canEdit && (
              <>
                <Tooltip content="Discard edits and rebuild from the transcript">
                  <Button variant="ghost" size="sm" loading={reset.isPending} disabled={!q.data?.custom && !dirty} onClick={() => (setDirty(false), reset.mutate())}>
                    <RotateCcw /> Reset
                  </Button>
                </Tooltip>
                <Button variant="ghost" size="sm" onClick={addAtPlayhead}>
                  <Plus /> Add at playhead
                </Button>
                <Button variant="primary" size="sm" loading={save.isPending} disabled={!dirty || probs.size > 0} onClick={() => save.mutate()}>
                  <Save /> Save
                </Button>
              </>
            )}
          </>
        }
      />
      {q.isLoading ? (
        <div className="p-5 text-center text-[13px] text-muted">Loading captions…</div>
      ) : cues.length === 0 ? (
        <EmptyState compact icon={Captions} title="No captions in this range" description="This source has no transcript lines here. Import an SRT/VTT or run transcription, or add captions manually." className="m-4 border-0" />
      ) : (
        <ul className="max-h-[26rem] divide-y divide-border overflow-y-auto" aria-label="Caption lines">
          {cues.map((c, i) => {
            const active = playhead >= c.start && playhead < c.end;
            const err = probs.get(i);
            return (
              <li key={`${i}-${c.start}`} className={cn("space-y-2 px-4 py-3", active && "bg-accent/[0.07]")}>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => onSeek(c.start)} className="tabular w-14 text-left text-xs font-medium text-accent-strong hover:underline" aria-label={`Jump to ${formatDuration(c.start, true)}`}>
                    {formatDuration(c.start, true)}
                  </button>
                  <TimeInput label="Start" value={c.start} disabled={!canEdit} onChange={(v) => patch(i, { start: v })} />
                  <span className="text-xs text-subtle">→</span>
                  <TimeInput label="End" value={c.end} disabled={!canEdit} onChange={(v) => patch(i, { end: v })} />
                  <span className="tabular text-[11px] text-subtle">{(c.end - c.start).toFixed(1)}s</span>
                  {canEdit && (
                    <span className="ml-auto flex gap-0.5">
                      <Tooltip content="Split at the playhead">
                        <Button variant="ghost" size="icon-sm" aria-label="Split caption at playhead" disabled={!(playhead > c.start + 0.3 && playhead < c.end - 0.3)} onClick={() => split(i)}>
                          <Scissors />
                        </Button>
                      </Tooltip>
                      <Tooltip content="Merge with the next caption">
                        <Button variant="ghost" size="icon-sm" aria-label="Merge with next caption" disabled={i === cues.length - 1} onClick={() => merge(i)}>
                          <Merge />
                        </Button>
                      </Tooltip>
                      <Tooltip content="Delete caption">
                        <Button variant="ghost" size="icon-sm" aria-label="Delete caption" onClick={() => edit(cues.filter((_, k) => k !== i))}>
                          <Trash2 />
                        </Button>
                      </Tooltip>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Input
                    aria-label={`Caption text ${i + 1}`}
                    value={c.text}
                    maxLength={200}
                    disabled={!canEdit}
                    aria-invalid={!!err}
                    onChange={(e) => patch(i, { text: e.target.value })}
                    className={cn("h-9 pr-14 text-[13.5px]", c.text.length > lineChars * 2 && "border-warning/60")}
                  />
                  <span className={cn("tabular pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px]", c.text.length > lineChars * 2 ? "text-warning" : "text-subtle")}>
                    {c.text.length}/{lineChars * 2}
                  </span>
                </div>
                {err && (
                  <p role="alert" className="text-xs text-danger">
                    {err}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function TimeInput({ label, value, onChange, disabled }: { label: string; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  const [text, setText] = useState(value.toFixed(2));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText(value.toFixed(2));
  }, [value, focus]);
  return (
    <Input
      aria-label={`${label} time in seconds`}
      value={text}
      disabled={disabled}
      inputMode="decimal"
      onFocus={() => setFocus(true)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = parseFloat(text);
        if (!isNaN(n) && n >= 0) onChange(r2(n));
        setFocus(false);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="tabular h-8 w-[4.6rem] px-2 text-center text-xs"
    />
  );
}
