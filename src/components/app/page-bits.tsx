"use client";

import { AlertTriangle, RefreshCw, type LucideIcon } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/controls";
import { NumberTicker } from "@/components/motion/number-ticker";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/api";
import { createContext, useContext, useEffect, useState } from "react";

/* ---------------------------------------------------------------- breadcrumb override */
const CrumbCtx = createContext<{ label: string | null; set: (l: string | null) => void }>({ label: null, set: () => undefined });
export const CrumbProvider = ({ children }: { children: React.ReactNode }) => {
  const [label, set] = useState<string | null>(null);
  return <CrumbCtx.Provider value={{ label, set }}>{children}</CrumbCtx.Provider>;
};
export const useCrumbLabel = () => useContext(CrumbCtx).label;
/** Pages call this with their entity name so the breadcrumb shows "Projects / Founders Podcast" instead of an id. */
export function useCrumb(label: string | null | undefined) {
  const { set } = useContext(CrumbCtx);
  useEffect(() => {
    set(label ?? null);
    return () => set(null);
  }, [label, set]);
}

/* ---------------------------------------------------------------- page header */
/** Page title block. The title reveals word by word on mount (CSS only, accessible name stays intact). */
export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-7 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0 space-y-2">
        {eyebrow && (
          <div className="eyebrow flex items-center gap-2 text-subtle">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            {eyebrow}
          </div>
        )}
        <h1 className="truncate font-display text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] md:text-[30px]">
          {typeof title === "string" ? <WordReveal text={title} /> : title}
        </h1>
        {description && <p className="max-w-2xl animate-[cf-enter_400ms_var(--ease-out)_120ms_both] text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex animate-[cf-enter_360ms_var(--ease-out)_80ms_both] flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Word-by-word reveal. Decorative split copies are aria-hidden; screen readers get the plain string. */
export function WordReveal({ text, className, step = 45 }: { text: string; className?: string; step?: number }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((w, i) => (
          <React.Fragment key={i}>
            {i > 0 && " "}
            <span className="inline-block overflow-hidden pb-[0.08em] align-bottom">
              <span className="inline-block animate-[cf-word_560ms_var(--ease-out)_both]" style={{ animationDelay: `${i * step}ms` }}>
                {w}
              </span>
            </span>
          </React.Fragment>
        ))}
      </span>
    </span>
  );
}

/* ---------------------------------------------------------------- empty / error / loading */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("cf-enter flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong/70 text-center", compact ? "px-6 py-10" : "px-6 py-16", className)}>
      <div className="relative mb-4 grid size-12 place-items-center rounded-xl border border-border bg-surface-2 text-muted shadow-lift">
        <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-surface bg-accent" aria-hidden />
        <Icon className="size-5" />
      </div>
      <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em]">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = "Couldn't load this", className }: { error: unknown; onRetry?: () => void; title?: string; className?: string }) {
  return (
    <div role="alert" className={cn("cf-enter flex flex-col items-center rounded-xl border border-danger/25 bg-danger/[0.04] px-6 py-12 text-center", className)}>
      <AlertTriangle className="mb-3 size-6 text-danger" />
      <h3 className="font-display text-[16px] font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-[13px] text-muted">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw /> Try again
        </Button>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

/* ---------------------------------------------------------------- misc small pieces */
export function Panel({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <section className={cn("cf-enter rounded-xl border border-border bg-surface shadow-lift", className)} {...p}>
      {children}
    </section>
  );
}

export function PanelHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b border-border px-5 py-3.5", className)}>
      <div className="min-w-0">
        <h2 className="text-[13.5px] font-semibold tracking-[-0.005em]">{title}</h2>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "danger" | "warning" | "success" }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow truncate text-subtle">{label}</div>
      <div
        className={cn(
          "tabular mt-2 font-display text-[30px] font-semibold leading-none tracking-[-0.035em]",
          tone === "danger" && "text-danger",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
        )}
      >
        {typeof value === "number" ? <NumberTicker value={value} /> : value}
      </div>
      {sub && <div className="mt-1.5 text-xs text-subtle">{sub}</div>}
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-[13px]">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}

export { Skeleton };

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border border-border-strong bg-[linear-gradient(140deg,var(--surface-3),var(--surface))] font-display text-[11px] font-semibold text-foreground", className)} aria-hidden>
      {initials}
    </span>
  );
}
