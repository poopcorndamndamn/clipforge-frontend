"use client";

import * as LabelPrimitive from "@radix-ui/react-label";
import * as React from "react";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-lg border border-field-border bg-surface px-3 text-sm text-foreground placeholder:text-subtle transition-colors hover:border-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger";

/** What a Field tells the control inside it: which id it labels, and whether the control is in error or has a hint to read out. */
const FieldContext = React.createContext<{
  id?: string;
  invalid: boolean;
  describedBy?: string;
}>({ invalid: false });

/** aria-invalid and aria-describedby for the control a Field belongs to (matched by id), unless the caller set them. */
function useFieldAria(
  id: string | undefined,
  props: Pick<React.AriaAttributes, "aria-invalid" | "aria-describedby">,
) {
  const ctx = React.useContext(FieldContext);
  if (!id || ctx.id !== id) return {};
  return {
    "aria-invalid": props["aria-invalid"] ?? (ctx.invalid ? (true as const) : undefined),
    "aria-describedby": props["aria-describedby"] ?? ctx.describedBy,
  };
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => {
  const aria = useFieldAria(props.id, props);
  return (
    <input
      ref={ref}
      type={type}
      className={cn(field, "h-9", className)}
      {...props}
      {...aria}
    />
  );
});
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  const aria = useFieldAria(props.id, props);
  return (
    <textarea
      ref={ref}
      className={cn(field, "min-h-20 resize-y py-2", className)}
      {...props}
      {...aria}
    />
  );
});
Textarea.displayName = "Textarea";

export const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn("text-[13px] font-medium text-foreground", className)}
    {...props}
  />
));
Label.displayName = "Label";

/** Label + control + hint/error, wired for accessibility. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
  optional?: boolean;
}) {
  const messageId = htmlFor ? `${htmlFor}-msg` : undefined;
  const ctx = React.useMemo(
    () => ({
      id: htmlFor,
      invalid: !!error,
      describedBy: error || hint ? messageId : undefined,
    }),
    [htmlFor, error, hint, messageId],
  );
  return (
    <FieldContext.Provider value={ctx}>
      <div className={cn("space-y-1.5", className)}>
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={htmlFor}>{label}</Label>
          {optional && <span className="text-xs text-subtle">Optional</span>}
        </div>
        {children}
        {error ? (
          <p id={messageId} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={messageId} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
