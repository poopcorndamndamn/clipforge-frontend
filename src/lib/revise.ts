/**
 * "Revise a clip in plain English": types for `POST /api/clips/{id}/revise` and the small pure helpers behind the box.
 *
 * The server reads the note with fixed rules (no AI, no guessing). It returns what it applied, what it could not map
 * (verbatim), and the updated clip. Types are written by hand until api-types.ts is regenerated.
 */

export const NOTE_MAX = 300;

export type ReviseApplied = { key: string; text: string };

export type ReviseResponse<C> = {
  applied: ReviseApplied[];
  ignored: string[];
  clip: C;
};

export type ExampleGroup = "trim" | "length" | "captions" | "framing" | "audio" | "overlay";

export type ReviseExample = {
  /** The note the chip puts in the field. Every example uses wording the server's rules understand. */
  note: string;
  group: ExampleGroup;
};

export const REVISE_EXAMPLES: readonly ReviseExample[] = [
  { note: "Start 2 seconds later", group: "trim" },
  { note: "Cut the first 3 seconds", group: "trim" },
  { note: "Make it 25 seconds", group: "length" },
  { note: "Make the captions green", group: "captions" },
  { note: "Captions bigger", group: "captions" },
  { note: "Use karaoke captions", group: "captions" },
  { note: "Zoom in", group: "framing" },
  { note: "Make it square", group: "framing" },
  { note: "Cut the pauses", group: "audio" },
  { note: "Turn the title off", group: "overlay" },
];

/** Whitespace squeezed to single spaces and trimmed, which is how the note is sent. */
export function normalizeNote(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export type NoteCheck = { ok: true; note: string } | { ok: false; reason: "empty" | "too_long"; message: string };

export function checkNote(raw: string): NoteCheck {
  const note = normalizeNote(raw);
  if (note.length === 0) return { ok: false, reason: "empty", message: "Type what to change first." };
  if (note.length > NOTE_MAX) return { ok: false, reason: "too_long", message: `Keep it under ${NOTE_MAX} characters (it is ${note.length}).` };
  return { ok: true, note };
}

function lowerFirst(s: string): string {
  return s.length > 0 ? s[0]!.toLowerCase() + s.slice(1) : s;
}

/**
 * Adds an example to what is already typed: "Start 2 seconds later" then "Captions bigger" gives
 * "Start 2 seconds later, captions bigger". Returns the current text untouched when the result would not fit.
 */
export function appendExample(current: string, example: string): string {
  const base = current.replace(/[\s,;]+$/, "");
  if (base.trim().length === 0) return example;
  const next = `${base}, ${lowerFirst(example)}`;
  return normalizeNote(next).length <= NOTE_MAX ? next : current;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export type ReviseOutcome = "done" | "partial" | "nothing";

/** One plain sentence about the result, and which of three looks to give it. */
export function summarize(applied: number, ignored: number): { outcome: ReviseOutcome; headline: string } {
  if (applied > 0 && ignored === 0) return { outcome: "done", headline: `${plural(applied, "change", "changes")} made.` };
  if (applied > 0) return { outcome: "partial", headline: `${plural(applied, "change", "changes")} made. ${plural(ignored, "part", "parts")} of your note ${ignored === 1 ? "was" : "were"} not understood.` };
  if (ignored > 0) return { outcome: "nothing", headline: "Nothing changed. None of that matched something Hilitr can do from a note." };
  return { outcome: "nothing", headline: "Nothing changed." };
}
