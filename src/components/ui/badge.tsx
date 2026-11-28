import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import type { BadgeTone } from "@/lib/constants";
import { cn } from "@/lib/utils";

const badge = cva("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium leading-5 tracking-[0.005em]", {
  variants: {
    tone: {
      neutral: "border-border bg-surface-2 text-muted",
      accent: "border-accent/30 bg-accent/10 text-accent",
      success: "border-success/25 bg-success/10 text-success",
      warning: "border-warning/25 bg-warning/10 text-warning",
      danger: "border-danger/25 bg-danger/10 text-danger",
      blue: "border-blue/25 bg-blue/10 text-blue",
    },
  },
  defaultVariants: { tone: "neutral" },
});

const dotColor: Record<BadgeTone, string> = {
  neutral: "bg-subtle",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  blue: "bg-blue",
};

export function Badge({
  className,
  tone = "neutral",
  dot,
  pulse,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge> & { dot?: boolean; pulse?: boolean }) {
  return (
    <span className={cn(badge({ tone }), className)} {...props}>
      {dot && (
        <span className="relative flex size-1.5">
          {pulse && <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-60", dotColor[tone!])} />}
          <span className={cn("relative inline-flex size-1.5 rounded-full", dotColor[tone!])} />
        </span>
      )}
      {children}
    </span>
  );
}

export function StatusBadge({ map, value, pulse }: { map: Record<string, { label: string; tone: BadgeTone }>; value: string; pulse?: boolean }) {
  const s = map[value] ?? { label: value, tone: "neutral" as BadgeTone };
  return (
    <Badge tone={s.tone} dot pulse={pulse ?? ["rendering", "running", "processing"].includes(value)}>
      {s.label}
    </Badge>
  );
}
