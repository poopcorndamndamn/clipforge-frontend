import { CalendarClock, Check, Copy, Cpu, Download, ExternalLink, Laptop } from "lucide-react";
import { cn } from "@/lib/utils";
import { Window } from "../kit";

// Rendering, the post pack and the planner. Labels are the app's; titles, times and copy are an example.

/** Hero: pick where it renders, watch the real encoder position, download when ready. */
export function ExportVisual() {
  return (
    <Window label="Exports">
      <div className="grid grid-cols-2 gap-2">
        {[
          { icon: Cpu, t: "The server", h: "FFmpeg, all extras", on: true },
          { icon: Laptop, t: "This device", h: "Rendered in your browser", on: false },
        ].map(({ icon: Icon, t, h, on }) => (
          <div key={t} className={cn("rounded-xl border p-3", on ? "border-foreground bg-surface-3" : "border-border")}>
            <Icon className="size-4 text-muted" />
            <div className="mt-2 text-[13px] font-medium">{t}</div>
            <div className="text-[11px] text-subtle">{h}</div>
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-2">
        {[
          { r: "9:16", s: "1080×1920", t: "Lead with the thing itself", state: "Rendering" },
          { r: "4:5", s: "1080×1350", t: "Watch what happens next", state: "Ready" },
          { r: "1:1", s: "1080×1080", t: "Fix the hook first", state: "Ready" },
          { r: "9:16", s: "720×1280", t: "The room went quiet", state: "Queued" },
        ].map((x) => (
          <li key={x.t} className="rounded-xl border border-border bg-surface-2 p-3">
            <div className="flex items-center gap-3">
              <span className="timecode w-9 shrink-0 text-[12.5px] font-semibold">{x.r}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium">{x.t}</span>
                <span className="timecode block text-[10.5px] text-subtle">{x.s} · MP4</span>
              </span>
              {x.state === "Ready" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background">
                  <Download className="size-3" /> Download
                </span>
              ) : (
                <span className={cn("label text-[10px]", x.state === "Rendering" ? "text-foreground" : "text-subtle")}>{x.state}</span>
              )}
            </div>
            {x.state === "Rendering" && (
              <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full origin-left bg-accent [animation:render-fill_5s_var(--ease-in-out)_infinite]" />
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="label mt-3 text-subtle">Progress is the encoder&apos;s real position</div>
    </Window>
  );
}

/** "Post it": caption and hashtags written from what the clip says, per platform. */
export function PostItVisual() {
  return (
    <Window label="Post it">
      <div className="flex gap-1 rounded-full border border-border p-0.5 text-[11.5px]">
        {["Instagram Reels", "YouTube Shorts"].map((t, i) => (
          <span key={t} className={cn("flex-1 rounded-full py-1 text-center", i === 0 ? "bg-surface-3" : "text-subtle")}>
            {t}
          </span>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-border bg-surface-2 p-3.5 text-[13px] leading-relaxed">
        Most people lose viewers before the clip even starts. The fix is simpler than you think: open on the point, not the preamble.
        <div className="mt-2 text-accent-strong">#podcast #creators #hooks #shortform</div>
      </div>
      <div className="mt-3 text-[11.5px] text-subtle">Draft hooks</div>
      <ul className="mt-1.5 space-y-1.5">
        {["The first three seconds decide everything", "Stop warming up. Start with the point."].map((h) => (
          <li key={h} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-[12.5px]">
            <span className="truncate">{h}</span>
            <Copy className="size-3.5 shrink-0 text-subtle" />
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 text-[12px] font-semibold text-background">
          <CalendarClock className="size-3.5" /> Plan it
        </span>
        <span className="inline-flex items-center gap-1 text-[11.5px] text-subtle">
          Open the app to post <ExternalLink className="size-3" />
        </span>
      </div>
    </Window>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const POSTS: Record<number, { t: string; p: string; s: "posted" | "reminded" | "planned" }[]> = {
  0: [{ t: "Lead with it", p: "Reels", s: "posted" }],
  1: [{ t: "What happens next", p: "Shorts", s: "posted" }],
  2: [{ t: "Fix the hook", p: "Reels", s: "reminded" }],
  3: [{ t: "Room went quiet", p: "Shorts", s: "planned" }],
  5: [
    { t: "Ten years", p: "Reels", s: "planned" },
    { t: "Say less", p: "Shorts", s: "planned" },
  ],
};

/** The post planner: when each clip goes out. Reminders, never auto-posting. */
export function PlannerVisual() {
  return (
    <Window label="Post planner">
      <div className="grid grid-cols-7 gap-1.5">
        {DAYS.map((d, i) => (
          <div key={d} className="min-h-40 rounded-lg border border-border p-1.5">
            <div className="label text-[9px] text-subtle">{d}</div>
            <div className="mt-1.5 space-y-1">
              {(POSTS[i] ?? []).map((p) => (
                <div key={p.t} className={cn("rounded-md border px-1.5 py-1", p.s === "posted" ? "border-border bg-surface-3" : p.s === "reminded" ? "border-accent/60 bg-accent/10" : "border-border")}>
                  <div className="truncate text-[10px] font-medium leading-tight">{p.t}</div>
                  <div className="mt-0.5 flex items-center gap-0.5 text-[9px] text-subtle">
                    {p.s === "posted" && <Check className="size-2.5" />}
                    {p.p}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-subtle">
        <span>Planned</span>
        <span className="text-accent-strong">Time to post</span>
        <span>Posted (you)</span>
      </div>
    </Window>
  );
}
