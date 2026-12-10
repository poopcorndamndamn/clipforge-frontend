import { Flame, Sparkles } from "lucide-react";
import { ClipCard } from "../../landing/clip-card";
import { CLIPS } from "../../landing/content";
import { Window } from "../kit";

// Pictures of what AI clipping does in the app. Numbers are one example run, not measurements.

function wave(n: number, seed = 7): number[] {
  let h = seed;
  return Array.from({ length: n }, () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return 14 + ((h >>> 9) % 86);
  });
}

const MOMENTS = [
  { at: 8, len: 5 },
  { at: 21, len: 4 },
  { at: 39, len: 6 },
  { at: 61, len: 5 },
  { at: 83, len: 5 },
];

const RANKED = [
  { clip: CLIPS[12], title: "Watch what happens next", reason: "Open loop that pays off inside 40 seconds" },
  { clip: CLIPS[0], title: "Lead with the thing itself", reason: "Strong hook in the first line, one clear takeaway" },
  { clip: CLIPS[10], title: "Fix the hook first", reason: "Self-contained advice, quotable last line" },
];

/** A whole recording as one waveform, with the moments lifted out and ranked. */
export function MomentsVisual() {
  return (
    <Window label="Suggested moments">
      <div className="flex items-center justify-between text-[12.5px]">
        <span className="truncate font-medium">founders-podcast-ep41.mp4</span>
        <span className="timecode text-[11px] text-subtle">58:12 · 5 moments</span>
      </div>
      <div className="relative mt-4 h-20 overflow-hidden rounded-lg bg-surface-2 px-2">
        <div className="absolute inset-x-2 inset-y-3 flex items-center gap-[2px]">
          {wave(110).map((b, i) => (
            <span key={i} className="flex-1 rounded-[1px] bg-muted/40" style={{ height: `${b}%` }} />
          ))}
        </div>
        {MOMENTS.map((m, i) => (
          <span key={m.at} className="absolute inset-y-2 rounded-md border border-accent bg-accent/20" style={{ left: `${m.at}%`, width: `${m.len}%` }}>
            <span className="timecode absolute -top-px left-1 text-[9px] text-accent-strong">{i + 1}</span>
          </span>
        ))}
        <span className="absolute inset-y-0 w-px bg-foreground [animation:playhead_9s_linear_infinite]" />
      </div>
      <div className="timecode mt-1.5 flex justify-between text-[10px] text-subtle">
        <span>00:00</span>
        <span>15:00</span>
        <span>30:00</span>
        <span>45:00</span>
        <span>58:12</span>
      </div>
      <ol className="mt-5 space-y-2.5">
        {RANKED.map((m, i) => (
          <li key={m.title} className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-2.5">
            <span className="timecode w-5 text-center text-[12px] text-subtle">{i + 1}</span>
            <ClipCard clip={m.clip} compact className="w-10" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium">{m.title}</div>
              <div className="truncate text-[11.5px] text-subtle">{m.reason}</div>
            </div>
            <span className="timecode flex items-center gap-1 rounded-md bg-surface-3 px-1.5 py-0.5 text-[12px] font-semibold text-accent-strong">
              <Flame className="size-3" />
              {m.clip.score.toFixed(1)}
            </span>
          </li>
        ))}
      </ol>
    </Window>
  );
}

const CHOICES: [string, string][] = [
  ["Caption style", "Viral"],
  ["Words per line", "3 words"],
  ["Highlight colour", "Yellow"],
  ["Caption animation", "Pop in"],
  ["Emojis", "No emojis"],
  ["Clip length", "Short, 15 to 30 s"],
  ["How many clips", "5 clips"],
];

/** "Describe how you want your clips": the sentence plus the menu choices that win over it. */
export function WishesVisual() {
  return (
    <Window label="Describe how you want your clips">
      <div className="rounded-xl border border-border bg-surface-2 p-3.5 text-[13.5px] leading-relaxed">
        <Sparkles className="mb-2 size-4 text-accent" />
        Five short clips about pricing mistakes, big yellow captions, three words at a time, with a pop.
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2">
        {CHOICES.map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border px-3 py-2">
            <dt className="text-[11px] text-subtle">{k}</dt>
            <dd className="mt-0.5 text-[13px] font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[11.5px] text-subtle">Anything picked from the menus wins over the sentence.</p>
    </Window>
  );
}

const PARTS = [
  { label: "Hook", value: 9.1, note: "Opens on the claim, not the context" },
  { label: "Length", value: 8.0, note: "38 s: inside the sweet spot" },
  { label: "Pace", value: 8.7, note: "No pause longer than half a second" },
  { label: "Captions", value: 8.2, note: "Three words a line, key word lit" },
];

/** The viral meter as the editor shows it: an estimate with its reasons. */
export function ViralVisual() {
  return (
    <Window label="Viral meter">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[13px] font-semibold">How well this clip should work as short-form</div>
          <div className="text-[11.5px] text-subtle">An estimate from the clip itself</div>
        </div>
        <div className="text-right">
          <div className="display-md tabular text-[2.6rem] text-success">8.6</div>
          <div className="text-[11px] text-subtle">Strong · out of 10</div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {[
          ["Instagram Reels", "8.8"],
          ["YouTube Shorts", "8.4"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border bg-surface-2 px-3 py-2">
            <div className="text-[11.5px] text-subtle">{k}</div>
            <div className="tabular text-lg font-semibold text-success">
              {v}
              <span className="text-xs font-normal text-subtle"> /10</span>
            </div>
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-3">
        {PARTS.map((p) => (
          <li key={p.label}>
            <div className="flex justify-between text-[12px]">
              <span className="font-medium">{p.label}</span>
              <span className="tabular text-muted">{p.value.toFixed(1)}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-foreground" style={{ width: `${p.value * 10}%` }} />
            </div>
            <div className="mt-0.5 text-[11px] text-subtle">{p.note}</div>
          </li>
        ))}
      </ul>
    </Window>
  );
}
