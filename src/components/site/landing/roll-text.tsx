import { cn } from "@/lib/utils";

/** Hover roll: the label slides up letter by letter and a copy rolls in from below. Parent needs `roll-trigger`. */
export function RollText({ text, className }: { text: string; className?: string }) {
  const chars = Array.from(text);
  const row = chars.map((char, index) => (
    <span key={index} className="roll-char" style={{ ["--i" as string]: index }}>
      {char}
    </span>
  ));
  return (
    <span className={cn("roll", className)}>
      <span className="sr-only">{text}</span>
      <span className="roll-row" aria-hidden>
        {row}
      </span>
      <span className="roll-row" aria-hidden>
        {row}
      </span>
    </span>
  );
}
