"use client";

import { Check, Film, ImageIcon, Languages, Mic, Music, Scissors, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { prefersReducedMotion } from "../../landing/motion";
import { Window } from "../kit";
import { CaptionLine } from "./captions";

// The clip editor (app/(app)/editor/[id]) drawn as one window: player, caption list, panels and timeline.
// Labels are the app's own; the clip and its numbers are an example.

const CUES = ["THE FIRST THREE", "SECONDS DECIDE", "EVERYTHING", "SO LEAD WITH IT"];
const STEPS = 6; // words in the caption sentence the player shows

function useTick(ms: number, start = 2) {
  const [t, setT] = useState(start);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && setT((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return t;
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={cn("inline-flex h-[18px] w-8 shrink-0 items-center rounded-full px-0.5", on ? "bg-accent" : "bg-surface-3")}>
      <span className={cn("size-3.5 rounded-full", on ? "ml-auto bg-on-accent" : "bg-foreground/70")} />
    </span>
  );
}

/** Hero: the whole editor, playing. */
export function EditorVisual() {
  const tick = useTick(520);
  const spoken = tick % (STEPS + 2);
  const word = Math.min(STEPS - 1, spoken);
  const cue = word < 3 ? 0 : word < 5 ? 1 : 2;
  return (
    <Window label="Clip editor">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium">Lead with the thing itself</div>
          <div className="timecode text-[10.5px] text-subtle">EP 41 · 12:44.2 → 13:22.6 · 0:38</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="flex items-center gap-1 text-[11px] text-subtle">
            <Check className="size-3" /> Saved
          </span>
          <span className="rounded-full bg-foreground px-3 py-1 text-[11.5px] font-semibold text-background">Render export</span>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,0.78fr)_minmax(0,1fr)]">
        {/* player */}
        <div className="grain relative mx-auto aspect-[9/16] w-3/5 overflow-hidden rounded-[12px] sm:w-full bg-[var(--plate-ink)] [container-type:inline-size]">
          <div className="absolute inset-0 bg-[radial-gradient(90%_60%_at_60%_25%,rgb(255_59_31/0.5),transparent_62%),radial-gradient(80%_50%_at_10%_100%,rgb(36_72_255/0.4),transparent_60%)]" />
          <div className="absolute left-1/2 top-[24%] h-[30%] w-[46%] -translate-x-1/2 rounded-[8px] border border-white/40" />
          <span className="label absolute left-[6%] top-[5%] flex items-center gap-1 text-[8px] text-white/70">
            <span className="size-1.5 rounded-full bg-[#ff3b1f]" /> Speaker 1
          </span>
          <div className="absolute inset-x-[5%] bottom-[18%]">
            <CaptionLine style="viral" spoken={word} />
          </div>
        </div>

        {/* side panel */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex gap-1 rounded-full border border-border p-0.5 text-[11px]">
            {["Captions", "Make it hit", "Extras", "Post it"].map((t, i) => (
              <span key={t} className={cn("flex-1 truncate rounded-full py-1 text-center", i === 0 ? "bg-surface-3 text-foreground" : "text-subtle")}>
                {t}
              </span>
            ))}
          </div>
          <ol className="space-y-1">
            {CUES.map((c, i) => (
              <li key={c} className={cn("flex items-center gap-2 rounded-md border px-2 py-1.5 text-[11.5px] font-semibold transition-colors duration-300", i === cue ? "border-accent/70 bg-accent/10" : "border-border text-muted")}>
                <span className="timecode w-9 shrink-0 text-[9.5px] font-normal text-subtle">{["44.2", "45.9", "47.1", "48.4"][i]}</span>
                <span className="truncate">{c}</span>
              </li>
            ))}
          </ol>
          <div className="rounded-lg border border-border p-2.5">
            <div className="text-[11px] text-subtle">Frame</div>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {["9:16", "4:5", "1:1", "16:9"].map((r, i) => (
                <span key={r} className={cn("timecode rounded border py-0.5 text-center text-[10px]", i === 0 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
                  {r}
                </span>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
              <span className="rec-dot" /> Following the speaker
            </div>
          </div>
          <div className="mt-auto flex items-center justify-between rounded-lg border border-border px-2.5 py-2">
            <span className="text-[11px] text-subtle">Viral meter</span>
            <span className="tabular text-[15px] font-semibold text-success">8.6</span>
          </div>
        </div>
      </div>

      {/* timeline */}
      <div className="mt-4">
        <div className="relative h-14 overflow-hidden rounded-lg bg-surface-2">
          <div className="absolute inset-x-2 inset-y-2.5 flex items-center gap-[2px]">
            {Array.from({ length: 64 }, (_, i) => (
              <span key={i} className="flex-1 rounded-[1px] bg-muted/45" style={{ height: `${22 + ((i * 41) % 74)}%` }} />
            ))}
          </div>
          {/* cuts made by "Tidy cut" */}
          {[31, 57].map((x) => (
            <span key={x} className="absolute inset-y-2 w-[2.2%] bg-[repeating-linear-gradient(45deg,rgb(255_93_108/0.5)_0_3px,transparent_3px_6px)]" style={{ left: `${x}%` }} />
          ))}
          <div className="absolute inset-y-0 left-[12%] right-[14%] rounded-lg border-2 border-accent">
            <span className="absolute inset-y-0 -left-1.5 w-3 rounded-l-md bg-accent" />
            <span className="absolute inset-y-0 -right-1.5 w-3 rounded-r-md bg-accent" />
          </div>
          <span className="absolute inset-y-0 w-0.5 bg-foreground [animation:editor-playhead_6s_linear_infinite]" />
        </div>
        <div className="timecode mt-1.5 flex justify-between text-[10px] text-subtle">
          <span>IN 12:44.2</span>
          <span className="flex items-center gap-1">
            <Scissors className="size-3" /> 2 cuts · 1.4 s shorter
          </span>
          <span>OUT 13:22.6</span>
        </div>
      </div>
    </Window>
  );
}

/** "Make it hit": the tidy-up switches, as the editor shows them. */
export function MakeItHitVisual() {
  const rows: [string, string, boolean][] = [
    ["Filler words", "“um”, “uh”, “er”", true],
    ["Repeated words", "“the the”, “I I”", true],
    ["Long pauses", "Shortens silences over about half a second", true],
    ["Bleep curse words", "A bleep on the sound and stars in the captions", false],
  ];
  return (
    <Window label="Make it hit">
      <p className="text-[12px] text-muted">Short videos win on pace and the first three seconds. Cut the slack, open on your strongest line.</p>
      <ul className="mt-4 divide-y divide-border rounded-lg border border-border">
        {rows.map(([t, h, on]) => (
          <li key={t} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <span>
              <span className="block text-[13px] font-medium">{t}</span>
              <span className="block text-[11px] text-subtle">{h}</span>
            </span>
            <Toggle on={on} />
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between">
        <span className="rounded-full bg-foreground px-3.5 py-1.5 text-[12px] font-semibold text-background">Tidy cut</span>
        <span className="text-[11.5px] text-subtle">Undo any time</span>
      </div>
    </Window>
  );
}

/** Extras: everything you can add on top of the clip. */
export function ExtrasVisual() {
  const rows = [
    { icon: Film, t: "Intro and outro cards", h: "Your brand colour and logo, before and after", on: true },
    { icon: Music, t: "Music", h: "Made by CLIPFORGE, nothing to license", on: true },
    { icon: Mic, t: "Voice-over", h: "A local voice speaks your text", on: false },
    { icon: Languages, t: "Dub into another language", h: "Translated, spoken in a local voice", on: false },
    { icon: ImageIcon, t: "B-roll", h: "Cutaways to free CC0 photos that match the words", on: true },
    { icon: Sparkles, t: "Look", h: "Enhance, and eye contact", on: false },
  ];
  return (
    <Window label="Extras">
      <ul className="space-y-1.5">
        {rows.map(({ icon: Icon, t, h, on }) => (
          <li key={t} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
            <Icon className="size-4 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{t}</span>
              <span className="block truncate text-[11px] text-subtle">{h}</span>
            </span>
            <Toggle on={on} />
          </li>
        ))}
      </ul>
    </Window>
  );
}

/** Brand kit: your colour on the lit caption word, your logo in a corner of every render. */
export function BrandVisual() {
  return (
    <Window label="Brand kit">
      <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] gap-5">
        <div className="grain relative aspect-[9/16] overflow-hidden rounded-[12px] bg-[var(--plate-ink)] [container-type:inline-size]">
          <div className="absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_30%,rgb(36_72_255/0.55),transparent_65%)]" />
          <span className="absolute right-[6%] top-[4%] grid size-[16cqw] place-items-center rounded-[3cqw] bg-white/90 text-[5cqw] font-bold text-[#2448ff]">LOGO</span>
          <div className="absolute inset-x-[6%] bottom-[18%]">
            <p className="caption-type text-center text-[10cqw] text-white [text-shadow:0_2px_0_rgb(0_0_0/0.8)]">
              Say less, <span className="text-[#22D3EE]">show more</span>
            </p>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <div className="text-[11.5px] text-subtle">Caption highlight colour</div>
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-border px-2.5 py-2">
              <span className="size-5 rounded-full bg-[#22D3EE]" />
              <span className="timecode text-[12px]">#22D3EE</span>
            </div>
          </div>
          <div>
            <div className="text-[11.5px] text-subtle">Logo corner</div>
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              {["Top left", "Top right", "Bottom left", "Bottom right"].map((c, i) => (
                <span key={c} className={cn("rounded-md border py-1 text-center text-[11px]", i === 1 ? "border-foreground bg-foreground text-background" : "border-border text-muted")}>
                  {c}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11.5px] text-subtle">Logo size: 16% of the width</div>
            <div className="mt-2 h-1 rounded-full bg-surface-3">
              <div className="relative h-full w-[32%] rounded-full bg-accent">
                <span className="absolute -right-2 -top-1.5 size-4 rounded-full border-2 border-accent bg-background" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
}
