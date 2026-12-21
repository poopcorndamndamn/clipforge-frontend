"use client";

import { AlertTriangle, Check, CircleSlash, MessageSquareText, SendHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { Panel } from "@/components/app/page-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import { NOTE_MAX, REVISE_EXAMPLES, type ReviseResponse, appendExample, checkNote, summarize } from "@/lib/revise";
import { useApiMutation } from "@/lib/session";
import type { Clip } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Change a clip by typing what you want, like "start 2 seconds later, make captions green".
 * The server reads the note with fixed rules (English and simple Hinglish), applies what it understands and lists the rest.
 * Nothing is guessed, and no clip is created or deleted.
 */
export function ReviseBox({ clip, onChanged }: { clip: Clip; onChanged: (c: Clip) => void }) {
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const check = checkNote(text);
  const revise = useApiMutation<string, ReviseResponse<Clip>>((note) => api.post<ReviseResponse<Clip>>(`/clips/${clip.id}/revise`, { note }), {
    invalidate: [["clip"], ["caption-layout"], ["post-pack"]],
    silentError: true, // the error is shown inline, next to the field
    onSuccess: (out) => {
      // Only the unmatched parts stay in the field to be rephrased: keeping the whole note would apply the understood parts twice.
      setText(out.ignored.join(", "));
      onChanged(out.clip);
    },
  });

  const submit = () => {
    setTouched(true);
    if (!check.ok) return;
    revise.mutate(check.note);
  };

  const result = revise.data;
  const summary = result ? summarize(result.applied.length, result.ignored.length) : null;
  const fieldError = touched && !check.ok && check.reason === "too_long" ? check.message : undefined;
  const remaining = NOTE_MAX - text.length;

  return (
    <Panel className="p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <MessageSquareText className="size-4 text-accent-strong" aria-hidden /> Ask for a change
      </h2>
      <p className="mb-3 text-xs text-muted">Type it like you would say it. Hilitr applies what it understands and tells you what it did not.</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex gap-2"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="sr-only">
            What should change in this clip
          </label>
          <Input
            id={inputId}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (revise.isError) revise.reset();
            }}
            placeholder="start 2 seconds later, make captions green"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={hintId}
            className="h-10"
          />
        </div>
        <Button type="submit" variant="primary" size="md" loading={revise.isPending} disabled={text.trim().length === 0}>
          <SendHorizontal /> Apply
        </Button>
      </form>
      <p id={hintId} className={cn("mt-1.5 text-xs", fieldError ? "text-danger" : remaining <= 60 ? "text-warning" : "text-subtle")} role={fieldError ? "alert" : undefined}>
        {fieldError ?? (remaining <= 60 ? `${remaining} characters left. Use commas for several changes.` : "Use commas to ask for several changes at once.")}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Examples">
        {REVISE_EXAMPLES.map((e) => (
          <button
            key={e.note}
            type="button"
            onClick={() => setText((cur) => appendExample(cur, e.note))}
            className="rounded-full border border-border bg-surface-2 px-2.5 py-1 text-xs text-muted transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {e.note}
          </button>
        ))}
      </div>

      <div className="mt-4" aria-live="polite">
        {revise.isError && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/5 p-3 text-[13px]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Could not apply that</p>
              <p className="mt-0.5 text-xs text-muted">{revise.error.message}</p>
              <Button variant="secondary" size="sm" className="mt-2" onClick={submit}>
                Try again
              </Button>
            </div>
          </div>
        )}

        {result && summary && !revise.isError && (
          <div className="rounded-lg border border-border bg-surface-2/60 p-3 text-[13px]">
            <p className="font-medium">{summary.headline}</p>
            {result.applied.length > 0 && (
              <ul className="mt-2 space-y-1">
                {result.applied.map((a, i) => (
                  <li key={`${a.key}-${i}`} className="flex items-start gap-2 text-xs text-foreground">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                    <span>{a.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {result.ignored.length > 0 && (
              <div className="mt-3 border-t border-border pt-2.5">
                <p className="text-xs font-medium text-warning">Not understood, left as it was</p>
                <ul className="mt-1.5 space-y-1">
                  {result.ignored.map((s, i) => (
                    <li key={`${s}-${i}`} className="flex items-start gap-2 text-xs text-muted">
                      <CircleSlash className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                      <q className="break-words">{s}</q>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-subtle">The field above now holds only these parts. Rephrase them, or pick an example.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
