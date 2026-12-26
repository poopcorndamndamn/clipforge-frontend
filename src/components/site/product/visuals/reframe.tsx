import { cn } from "@/lib/utils";
import { Window } from "../kit";
import { CaptionLine } from "./captions";

// Reframing as the editor does it: a 16:9 source, a 9:16 crop that follows whoever is speaking.

/** A detected face box, the way a tracker draws it: corners and a tag. */
function Subject({ x, label, talkClass }: { x: string; label: string; talkClass: string }) {
  return (
    <div className="absolute top-[22%] h-[46%] w-[15%]" style={{ left: x }}>
      <div className="absolute inset-0 rounded-[10px] bg-[radial-gradient(60%_55%_at_50%_42%,rgb(242_241_237/0.22),transparent_70%)]" />
      {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "bottom-0 left-0 border-b-2 border-l-2", "bottom-0 right-0 border-b-2 border-r-2"].map((c) => (
        <span key={c} className={cn("absolute size-3 border-white/70", c)} />
      ))}
      <span className={cn("label absolute -bottom-6 left-0 whitespace-nowrap text-[9px] text-white/70", talkClass)}>{label}</span>
    </div>
  );
}

/** Hero: the crop window pans between two speakers as the conversation moves. */
export function ReframeVisual() {
  return (
    <Window label="Reframe · 9:16">
      <div className="grain relative aspect-video overflow-hidden rounded-[12px] bg-[var(--plate-ink)]">
        <div className="absolute inset-0 bg-[radial-gradient(60%_80%_at_25%_40%,rgb(255_59_31/0.35),transparent_65%),radial-gradient(60%_80%_at_75%_45%,rgb(36_72_255/0.35),transparent_65%)]" />
        <div className="absolute inset-x-0 bottom-0 h-[22%] bg-[linear-gradient(transparent,rgb(0_0_0/0.5))]" />
        <Subject x="19%" label="Speaker 1" talkClass="[animation:talk-a_8s_steps(1)_infinite]" />
        <Subject x="64%" label="Speaker 2" talkClass="[animation:talk-b_8s_steps(1)_infinite]" />
        {/* the 9:16 window: everything outside it is dimmed */}
        <div className="absolute inset-y-0 w-[31.6%] rounded-[6px] border-2 border-accent shadow-[0_0_0_200vmax_rgb(0_0_0/0.55)] [animation:crop-pan_8s_var(--ease-in-out)_infinite]">
          <span className="label absolute left-1.5 top-1.5 rounded bg-accent px-1 text-[9px] text-on-accent">9:16</span>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between text-[12.5px]">
        <span className="flex items-center gap-2">
          <span className="rec-dot" /> Following whoever is speaking
        </span>
        <span className="text-subtle">Lip movement matched to the voice</span>
      </div>
    </Window>
  );
}

const RATIOS = [
  { r: "9:16", w: 9, h: 16 },
  { r: "4:5", w: 4, h: 5 },
  { r: "1:1", w: 1, h: 1 },
  { r: "16:9", w: 16, h: 9 },
];

/** The four shapes, cut from the same source. */
export function RatiosVisual() {
  return (
    <Window label="Four shapes">
      <div className="flex h-56 items-end justify-between gap-3">
        {RATIOS.map((x) => (
          <div key={x.r} className="flex flex-1 flex-col items-center gap-2">
            <div
              className="grain relative w-full overflow-hidden rounded-[8px] bg-[var(--plate-ink)]"
              style={{ aspectRatio: `${x.w} / ${x.h}`, maxHeight: "11.5rem", width: x.w >= x.h ? "100%" : `${(x.w / x.h) * 100}%` }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_40%,rgb(255_59_31/0.45),transparent_65%)]" />
              <div className="absolute left-1/2 top-[38%] h-[30%] w-[22%] -translate-x-1/2 rounded-[6px] border border-white/50" />
            </div>
            <span className="timecode text-[12px]">{x.r}</span>
          </div>
        ))}
      </div>
    </Window>
  );
}

/** Fill the frame by cropping, or keep the whole frame over a blurred copy of itself. */
export function ModesVisual() {
  return (
    <Window label="Fill or Whole frame">
      <div className="grid grid-cols-2 gap-4">
        {[
          { mode: "Fill", fit: false },
          { mode: "Whole frame", fit: true },
        ].map(({ mode, fit }) => (
          <div key={mode}>
            <div className="grain relative aspect-[9/16] overflow-hidden rounded-[12px] bg-[var(--plate-ink)] [container-type:inline-size]">
              {fit ? (
                <>
                  <div className="absolute inset-0 scale-125 bg-[radial-gradient(60%_50%_at_30%_45%,rgb(255_59_31/0.7),transparent_70%),radial-gradient(60%_50%_at_70%_55%,rgb(36_72_255/0.7),transparent_70%)] blur-[10px]" />
                  <div className="absolute inset-x-0 top-1/2 aspect-video -translate-y-1/2 bg-[var(--plate-ink)]">
                    <div className="absolute inset-0 bg-[radial-gradient(40%_70%_at_28%_45%,rgb(255_59_31/0.5),transparent_70%),radial-gradient(40%_70%_at_72%_50%,rgb(36_72_255/0.5),transparent_70%)]" />
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(80%_55%_at_50%_42%,rgb(255_59_31/0.55),transparent_70%)]" />
              )}
              <div className="absolute inset-x-[6%] bottom-[14%]">
                <CaptionLine style="viral" spoken={2} size="sm" />
              </div>
            </div>
            <div className="mt-2 text-center text-[12.5px] font-medium">{mode}</div>
          </div>
        ))}
      </div>
    </Window>
  );
}
