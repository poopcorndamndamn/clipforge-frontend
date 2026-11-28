"use client";

import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import * as SeparatorPrimitive from "@radix-ui/react-separator";
import * as SliderPrimitive from "@radix-ui/react-slider";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- Switch / Checkbox */
export const Switch = React.forwardRef<React.ElementRef<typeof SwitchPrimitive.Root>, React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>>(
  ({ className, ...p }, ref) => (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        "group inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-surface-3 transition-[background-color,border-color] duration-200 ease-out data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...p}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-3.5 translate-x-[3px] rounded-full bg-foreground shadow-[0_1px_2px_rgb(0_0_0/0.4)] transition-[transform,background-color,width] duration-200 ease-[var(--ease-out)] group-active:w-4 data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-on-accent" />
    </SwitchPrimitive.Root>
  ),
);
Switch.displayName = "Switch";

export const Checkbox = React.forwardRef<React.ElementRef<typeof CheckboxPrimitive.Root>, React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>>(
  ({ className, ...p }, ref) => (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "pressable grid size-4 shrink-0 place-items-center rounded-[5px] border border-border-strong bg-surface transition-[background-color,border-color,transform] duration-150 ease-out hover:border-accent/70 data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-50",
        className,
      )}
      {...p}
    >
      <CheckboxPrimitive.Indicator className="data-[state=checked]:animate-in data-[state=checked]:zoom-in-75 data-[state=checked]:duration-150">
        <Check className="size-3 text-on-accent" strokeWidth={3.25} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  ),
);
Checkbox.displayName = "Checkbox";

/* ---------------------------------------------------------------- Slider / Progress */
export const Slider = React.forwardRef<React.ElementRef<typeof SliderPrimitive.Root>, React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>>(
  ({ className, ...p }, ref) => (
    <SliderPrimitive.Root ref={ref} className={cn("group relative flex h-5 w-full touch-none select-none items-center", className)} {...p}>
      <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-surface-3">
        <SliderPrimitive.Range className="absolute h-full bg-accent" />
      </SliderPrimitive.Track>
      {(p.value ?? p.defaultValue ?? [0]).map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          aria-label={p["aria-label"] ?? "Value"}
          className="block size-4 rounded-full border-2 border-accent bg-background shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_0%,transparent)] transition-[box-shadow,transform] duration-150 ease-out hover:shadow-[0_0_0_5px_color-mix(in_srgb,var(--accent)_18%,transparent)] focus-visible:outline-2 focus-visible:outline-accent active:scale-110"
        />
      ))}
    </SliderPrimitive.Root>
  ),
);
Slider.displayName = "Slider";

const progressTone = { accent: "bg-accent", success: "bg-success", danger: "bg-danger", blue: "bg-blue" } as const;

/** Determinate progress. Animates `transform` (compositor-only) instead of width. */
export function Progress({ value, className, tone = "accent", label = "Progress" }: { value: number; className?: string; tone?: keyof typeof progressTone; label?: string }) {
  const pct = Math.min(100, Math.max(0, value * 100));
  return (
    <ProgressPrimitive.Root value={pct} aria-label={label} className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)}>
      <ProgressPrimitive.Indicator
        className={cn("h-full w-full origin-left rounded-full transition-transform duration-500 ease-[var(--ease-out)]", progressTone[tone])}
        style={{ transform: `scaleX(${pct / 100})` }}
      />
    </ProgressPrimitive.Root>
  );
}

/* ---------------------------------------------------------------- Tabs */
// Tabs track their own active value so the active indicator can be a shared-layout element that glides
// between triggers (spring, no bounce, interruptible). Works for controlled and uncontrolled usage.
const TabsCtx = React.createContext<{ value: string | undefined; id: string } | null>(null);
type ListVariant = "underline" | "segmented";
const TabsListCtx = React.createContext<ListVariant>("underline");

export const Tabs = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Root>, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>>(
  ({ value, defaultValue, onValueChange, ...p }, ref) => {
    const [inner, setInner] = React.useState(defaultValue);
    const id = React.useId();
    const current = value ?? inner;
    return (
      <TabsCtx.Provider value={{ value: current, id }}>
        <TabsPrimitive.Root
          ref={ref}
          value={value}
          defaultValue={defaultValue}
          onValueChange={(v) => {
            if (value === undefined) setInner(v);
            onValueChange?.(v);
          }}
          {...p}
        />
      </TabsCtx.Provider>
    );
  },
);
Tabs.displayName = "Tabs";

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & { variant?: ListVariant }
>(({ className, variant = "underline", ...p }, ref) => (
  <TabsListCtx.Provider value={variant}>
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        "flex items-center overflow-x-auto overflow-y-hidden",
        variant === "underline" ? "gap-1 border-b border-border" : "gap-0.5 rounded-lg border border-border bg-surface p-0.5",
        className,
      )}
      {...p}
    />
  </TabsListCtx.Provider>
));
TabsList.displayName = "TabsList";

export const TabsTrigger = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Trigger>, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>>(
  ({ className, children, value, ...p }, ref) => {
    const ctx = React.useContext(TabsCtx);
    const variant = React.useContext(TabsListCtx);
    const active = ctx?.value === value;
    return (
      <TabsPrimitive.Trigger
        ref={ref}
        value={value}
        className={cn(
          "relative isolate inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium text-muted transition-colors duration-150 hover:text-foreground disabled:pointer-events-none disabled:opacity-45 data-[state=active]:text-foreground",
          variant === "underline" ? "-mb-px h-10 px-3" : "h-8 rounded-md px-3",
          className,
        )}
        {...p}
      >
        {active && (
          <motion.span
            layoutId={`tab-indicator-${ctx?.id}`}
            aria-hidden
            transition={{ type: "spring", duration: 0.32, bounce: 0 }}
            className={cn(
              "absolute -z-10",
              variant === "underline" ? "inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" : "inset-0 rounded-md bg-surface-3 shadow-[0_1px_0_0_rgb(255_255_255/0.04)_inset]",
            )}
          />
        )}
        {children}
      </TabsPrimitive.Trigger>
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

export const TabsContent = React.forwardRef<React.ElementRef<typeof TabsPrimitive.Content>, React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>>(
  ({ className, ...p }, ref) => <TabsPrimitive.Content ref={ref} className={cn("pt-5 focus-visible:outline-none data-[state=active]:animate-[cf-enter_260ms_var(--ease-out)_both]", className)} {...p} />,
);
TabsContent.displayName = "TabsContent";

export const Separator = ({ className, ...p }: React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>) => (
  <SeparatorPrimitive.Root className={cn("h-px w-full shrink-0 bg-border", className)} {...p} />
);

/* ---------------------------------------------------------------- Skeleton */
export function Skeleton({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-surface-2", className)} aria-hidden {...p}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/[0.035] to-transparent" />
    </div>
  );
}
