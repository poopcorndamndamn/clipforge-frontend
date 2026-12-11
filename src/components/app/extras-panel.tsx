"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Film, ImageIcon, Languages, Loader2, Mic, Music, Sparkles, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { api } from "@/lib/api";
import { useApiMutation, useApiQuery, useSession } from "@/lib/session";
import type { Clip, Job } from "@/lib/types";

type Options = {
  music_styles: Record<string, string>;
  languages: Record<string, string>;
  voices: string[];
  translators: string[];
  voice_engine: boolean;
  tracks: { id: string; name: string }[];
};
type Card = { text: string; sub?: string; seconds: number };
type Extras = {
  intro?: Card;
  outro?: Card;
  music?: { style: string; volume: number };
  voiceover?: { text: string; lang: string; at: number; duration_s: number };
  dub?: { lang: string; src: string; lines: { text: string }[] };
  broll?: { at: number; dur: number; kind: string; credit: string; page: string; query: string; name: string }[];
  enhance?: boolean;
  eyes?: boolean;
};

function Section({ icon, title, hint, children }: { icon: React.ReactNode; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-border pt-4 first:border-t-0 first:pt-0">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold">
        {icon} {title}
      </h3>
      {hint && <p className="mb-2 mt-0.5 text-xs text-muted">{hint}</p>}
      <div className="mt-2 space-y-3">{children}</div>
    </div>
  );
}

/** Watches a background job until it ends, then refreshes the clip. */
function useJob(jobId: string | null, onDone: () => void) {
  const qc = useQueryClient();
  const { user } = useSession();
  const q = useApiQuery<Job>(["job", jobId], jobId ? `/jobs/${jobId}` : null, {
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      if (st === "succeeded" || st === "failed" || st === "cancelled") {
        void qc.invalidateQueries({ queryKey: ["u", user.id, "clip"] });
        onDone();
        return false;
      }
      return 1200;
    },
  });
  return q.data;
}

export function ExtrasPanel({ clip, onChanged }: { clip: Clip; onChanged: (c: Clip) => void }) {
  const ex = (clip.extras ?? {}) as Extras;
  const opts = useApiQuery<Options>(["extras-options"], "/extras/options", { staleTime: 30_000 });
  const [job, setJob] = useState<string | null>(null);
  const jobState = useJob(job, () => setJob(null));
  const busy = !!job && (!jobState || jobState.status === "queued" || jobState.status === "running");
  const o = opts.data;
  const [introText, setIntroText] = useState(ex.intro?.text ?? clip.title);
  const [outroText, setOutroText] = useState(ex.outro?.text ?? "Follow for more");
  const [outroSub, setOutroSub] = useState(ex.outro?.sub ?? "");
  const [voiceText, setVoiceText] = useState(ex.voiceover?.text ?? "");
  const [voiceLang, setVoiceLang] = useState(ex.voiceover?.lang ?? "en");
  const [voiceAt, setVoiceAt] = useState(String(ex.voiceover?.at ?? 0));
  const [dubLang, setDubLang] = useState("hi");
  const [dubSrc, setDubSrc] = useState("en");
  const [brollCount, setBrollCount] = useState("3");
  const [brollMode, setBrollMode] = useState<"images" | "cards">("images");
  const file = useRef<HTMLInputElement>(null);

  const save = useApiMutation<Record<string, unknown>, Clip>((patch) => api.put<Clip>(`/clips/${clip.id}/extras`, patch), { invalidate: [["clip"]], onSuccess: onChanged });
  const start = useApiMutation<{ path: string; body: unknown }, Job>(({ path, body }) => api.post<Job>(`/clips/${clip.id}/${path}`, body), {
    silentError: false,
    onSuccess: (j) => setJob(j.id),
    invalidate: [["jobs"]],
  });
  const remove = useApiMutation<string, Clip>((name) => api.del<Clip>(`/clips/${clip.id}/extras/${name}`), { invalidate: [["clip"]], onSuccess: onChanged });
  const upload = useApiMutation<File, { id: string; name: string }>(
    (f) => {
      const form = new FormData();
      form.append("file", f);
      return api.upload<{ id: string; name: string }>("/music", form);
    },
    { success: "Track added", invalidate: [["extras-options"]] },
  );
  const removeTrack = useApiMutation<string>((id) => api.del(`/music/${id}`), { invalidate: [["extras-options"], ["clip"]] });
  const play = (style: string) => {
    if (style.startsWith("upload:")) return;
    void new Audio(`/api/music/preview?style=${style}&seconds=10`).play().catch(() => toast.error("Your browser blocked playing the sample."));
  };
  const dubTargets = (o?.voices ?? []).filter((l) => l !== dubSrc && (o?.translators ?? []).some((p) => p === `${dubSrc}-${l}` || (p.endsWith(`-${l}`) && (o?.translators ?? []).includes(`${dubSrc}-en`))));
  const voiceReady = !!o?.voice_engine && (o?.voices.length ?? 0) > 0;

  return (
    <Panel className="p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-accent-strong" /> Extras
      </h2>
      <p className="mb-4 text-xs text-muted">Intro and outro cards, music, a voice-over or a dub, B-roll. All made on this machine with free tools. Applied when you render.</p>
      {busy && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-border bg-surface-2/60 p-3 text-xs">
          <Loader2 className="size-4 animate-spin text-blue" /> {jobState?.stage ?? "Starting"} {jobState ? `${Math.round(jobState.progress * 100)}%` : ""}
        </div>
      )}
      {jobState?.status === "failed" && <p className="mb-3 text-xs text-danger">{jobState.error}</p>}

      <div className="space-y-4">
        <Section icon={<Film className="size-4" />} title="Intro and outro cards" hint="A short card before and after the clip, in your brand colour with your logo.">
          <label className="flex items-center justify-between text-[13px]">
            Intro card
            <Switch checked={!!ex.intro} onCheckedChange={(v) => save.mutate({ intro: v ? { text: introText || clip.title, seconds: 1.6 } : null })} aria-label="Intro card" />
          </label>
          {ex.intro && <Input value={introText} maxLength={140} onChange={(e) => setIntroText(e.target.value)} onBlur={() => save.mutate({ intro: { ...ex.intro, text: introText || clip.title } })} aria-label="Intro text" />}
          <label className="flex items-center justify-between text-[13px]">
            Outro card
            <Switch checked={!!ex.outro} onCheckedChange={(v) => save.mutate({ outro: v ? { text: outroText || "Follow for more", sub: outroSub, seconds: 2.4 } : null })} aria-label="Outro card" />
          </label>
          {ex.outro && (
            <div className="grid grid-cols-2 gap-2">
              <Input value={outroText} maxLength={140} onChange={(e) => setOutroText(e.target.value)} onBlur={() => save.mutate({ outro: { ...ex.outro, text: outroText || "Follow for more", sub: outroSub } })} aria-label="Outro text" />
              <Input value={outroSub} maxLength={60} placeholder="@yourhandle" onChange={(e) => setOutroSub(e.target.value)} onBlur={() => save.mutate({ outro: { ...ex.outro, text: outroText || "Follow for more", sub: outroSub } })} aria-label="Outro handle" />
            </div>
          )}
        </Section>

        <Section icon={<Music className="size-4" />} title="Music" hint="Made by CLIPFORGE, so there is nothing to license. Or add your own track (you need the right to use it).">
          <div className="flex gap-2">
            <Select value={ex.music?.style ?? "none"} onValueChange={(v) => save.mutate({ music: v === "none" ? null : { style: v, volume: ex.music?.volume ?? 0.35 } })}>
              <SelectTrigger aria-label="Music">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No music</SelectItem>
                {Object.entries(o?.music_styles ?? {}).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {k[0]!.toUpperCase() + k.slice(1)}: {v}
                  </SelectItem>
                ))}
                {(o?.tracks ?? []).map((t) => (
                  <SelectItem key={t.id} value={`upload:${t.id}`}>
                    My track: {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {ex.music && !ex.music.style.startsWith("upload:") && (
              <Button variant="secondary" size="sm" onClick={() => play(ex.music!.style)}>
                Listen
              </Button>
            )}
          </div>
          {ex.music && (
            <label className="block text-xs text-muted">
              Volume {Math.round(ex.music.volume * 100)}%
              <input type="range" min={5} max={100} value={Math.round(ex.music.volume * 100)} onChange={(e) => save.mutate({ music: { style: ex.music!.style, volume: Number(e.target.value) / 100 } })} className="w-full accent-[var(--accent)]" />
            </label>
          )}
          <input
            ref={file}
            type="file"
            aria-label="Music file"
            accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = "";
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" loading={upload.isPending} onClick={() => file.current?.click()}>
              <Upload /> Add my own track
            </Button>
            {(o?.tracks ?? []).map((t) => (
              <Badge key={t.id}>
                {t.name}{" "}
                <button type="button" onClick={() => removeTrack.mutate(t.id)} aria-label={`Remove ${t.name}`} className="ml-1 text-subtle hover:text-danger">
                  ×
                </button>
              </Badge>
            ))}
          </div>
        </Section>

        <Section icon={<Mic className="size-4" />} title="Voice-over" hint={voiceReady ? "A free local voice speaks your text over the clip. The original sound is turned down while it speaks." : "Needs the voice engine and a voice downloaded on the server."}>
          <Textarea value={voiceText} rows={2} maxLength={600} placeholder="What should the voice say?" onChange={(e) => setVoiceText(e.target.value)} aria-label="Voice-over text" disabled={!voiceReady} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Language" htmlFor="vo-lang">
              <Select value={voiceLang} onValueChange={setVoiceLang} disabled={!voiceReady}>
                <SelectTrigger id="vo-lang">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(o?.voices ?? []).map((l) => (
                    <SelectItem key={l} value={l}>
                      {o?.languages[l] ?? l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Starts at (seconds)" htmlFor="vo-at">
              <Input id="vo-at" type="number" min={0} step={0.5} value={voiceAt} onChange={(e) => setVoiceAt(e.target.value)} disabled={!voiceReady} />
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={!voiceReady || busy || voiceText.trim().length < 2} loading={start.isPending} onClick={() => start.mutate({ path: "voiceover", body: { text: voiceText, lang: voiceLang, at: Number(voiceAt) || 0 } })}>
              Make voice-over
            </Button>
            {ex.voiceover && (
              <>
                <audio controls src={`/api/clips/${clip.id}/extras/files/voice.wav`} className="h-8 flex-1" />
                <Button variant="ghost" size="sm" onClick={() => remove.mutate("voiceover")} aria-label="Remove voice-over">
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
        </Section>

        <Section icon={<Languages className="size-4" />} title="Dub into another language" hint="Translates what is said and speaks it in a free local voice, replacing the original voice. Works best on one clear speaker.">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Clip is in" htmlFor="dub-src">
              <Select value={dubSrc} onValueChange={setDubSrc}>
                <SelectTrigger id="dub-src">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(o?.languages ?? {}).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Dub into" htmlFor="dub-lang">
              <Select value={dubLang} onValueChange={setDubLang}>
                <SelectTrigger id="dub-lang">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(dubTargets.length ? dubTargets : o?.voices ?? []).map((l) => (
                    <SelectItem key={l} value={l}>
                      {o?.languages[l] ?? l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={!voiceReady || busy || dubLang === dubSrc} loading={start.isPending} onClick={() => start.mutate({ path: "dub", body: { lang: dubLang, src: dubSrc } })}>
              Dub the clip
            </Button>
            {ex.dub && (
              <>
                <Badge tone="success">Dubbed into {o?.languages[ex.dub.lang] ?? ex.dub.lang}</Badge>
                <audio controls src={`/api/clips/${clip.id}/extras/files/dub.wav`} className="h-8 flex-1" />
                <Button variant="ghost" size="sm" onClick={() => remove.mutate("dub")} aria-label="Remove dub">
                  <Trash2 />
                </Button>
              </>
            )}
          </div>
        </Section>

        <Section icon={<ImageIcon className="size-4" />} title="B-roll" hint="Short cutaways to a free photograph (CC0, no credit needed) that matches what is being said, while the voice carries on.">
          <div className="grid grid-cols-2 gap-2">
            <Select value={brollCount} onValueChange={setBrollCount}>
              <SelectTrigger aria-label="How many cutaways">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} cutaway{n > 1 ? "s" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={brollMode} onValueChange={(v) => setBrollMode(v as "images" | "cards")}>
              <SelectTrigger aria-label="B-roll type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="images">Photos</SelectItem>
                <SelectItem value="cards">Keyword cards</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={busy} loading={start.isPending} onClick={() => start.mutate({ path: "broll", body: { count: Number(brollCount), mode: brollMode } })}>
              Find B-roll
            </Button>
            {ex.broll && (
              <Button variant="ghost" size="sm" onClick={() => remove.mutate("broll")}>
                <Trash2 /> Clear
              </Button>
            )}
          </div>
          {ex.broll && (
            <ul className="grid grid-cols-3 gap-2">
              {ex.broll.map((b) => (
                <li key={b.name} className="overflow-hidden rounded-md border border-border text-[11px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/clips/${clip.id}/extras/files/${b.name}`} alt={b.query} className="aspect-[3/4] w-full object-cover" />
                  <div className="p-1 text-muted">
                    {b.at.toFixed(1)}s · {b.kind === "image" ? "photo" : "card"}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section icon={<Sparkles className="size-4" />} title="Look" hint="Server render only. Videos you kept on your own device are rendered in the browser without these.">
          <label className="flex items-center justify-between text-[13px]">
            <span>
              Enhance
              <span className="block text-xs text-muted">Denoise and sharpen: crisper soft or small videos</span>
            </span>
            <Switch checked={!!ex.enhance} onCheckedChange={(v) => save.mutate({ enhance: v })} aria-label="Enhance" />
          </label>
          <label className="flex items-center justify-between text-[13px]">
            <span>
              Eye contact
              <span className="block text-xs text-muted">Nudges the eyes toward the camera when someone glances down</span>
            </span>
            <Switch checked={!!ex.eyes} onCheckedChange={(v) => save.mutate({ eyes: v })} aria-label="Eye contact" />
          </label>
        </Section>
      </div>
    </Panel>
  );
}
