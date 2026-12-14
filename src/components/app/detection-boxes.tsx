import type { FrameFinds } from "@/lib/local/faces";

/** Cyan for people, amber for everything else, white for faces: never red or green, which already mean "wrong" and "right" elsewhere. */
const PERSON = "#67e8f9";
const THING = "#fbbf24";
const FACE = "#ffffff";

const pct = (n: number) => `${Math.round(Math.max(0, Math.min(1, n)) * 1000) / 10}%`;

/**
 * What CLIPFORGE sees in the current picture, drawn over the video: a box around every person and thing it recognises, and a
 * thin box around each face. Positions are fractions of the picture, so this sits on the video however large it is shown.
 * `aspect` is the picture's width divided by its height (a face is about as wide as 0.78 of its height).
 */
export function DetectionBoxes({ finds, aspect }: { finds: FrameFinds; aspect: number }) {
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="detection-boxes" aria-hidden="true">
      {finds.objects.map(([label, score, x, y, w, h], i) => {
        const colour = label === "person" ? PERSON : THING;
        return (
          <div key={`o${i}`} className="absolute rounded-[3px] border-2" style={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h), borderColor: colour }}>
            <span className="absolute left-0 top-0 whitespace-nowrap rounded-br-[3px] px-1.5 py-px text-[10px] font-semibold leading-tight text-black" style={{ background: colour }}>
              {label} {Math.round(score * 100)}%
            </span>
          </div>
        );
      })}
      {finds.faces.map(([cx, cy, h], i) => {
        const w = (0.78 * h) / aspect;
        return <div key={`f${i}`} className="absolute rounded-[3px] border" style={{ left: pct(cx - w / 2), top: pct(cy - h / 2), width: pct(w), height: pct(h), borderColor: FACE, boxShadow: "0 0 0 1px rgb(0 0 0 / .55)" }} />;
      })}
    </div>
  );
}
