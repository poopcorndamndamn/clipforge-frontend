"use client";

import { AlertTriangle, ArrowLeft, RefreshCw, type LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/controls";
import { cn } from "@/lib/utils";
import { errorMessage, isNotFound } from "@/lib/api";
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
          <div className="label flex items-center gap-2 text-subtle">
            <span aria-hidden className="size-1.5 rounded-full bg-accent" />
            {eyebrow}
          </div>
        )}
        <h1 className="display-md truncate text-[clamp(1.8rem,2.8vw,2.5rem)]">{title}</h1>
        {description && <p className="max-w-2xl text-[14px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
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
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong/70 text-center", compact ? "px-6 py-10" : "px-6 py-16", className)}>
      {/* the icon framed in viewfinder corners, like the mark */}
      <div aria-hidden className="relative mb-5 grid size-14 place-items-center text-muted">
        <span className="absolute left-0 top-0 size-3 rounded-tl-[3px] border-l-2 border-t-2 border-border-strong" />
        <span className="absolute right-0 top-0 size-3 rounded-tr-[3px] border-r-2 border-t-2 border-border-strong" />
        <span className="absolute bottom-0 left-0 size-3 rounded-bl-[3px] border-b-2 border-l-2 border-border-strong" />
        <span className="absolute bottom-0 right-0 size-3 rounded-br-[3px] border-b-2 border-r-2 border-border-strong" />
        <Icon className="size-5" />
      </div>
      <h3 className="display-md text-[19px]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** `back` is offered instead of "Try again" when the thing does not exist: retrying a 404 can only fail again. */
export function ErrorState({ error, onRetry, title = "Couldn't load this", className, back }: { error: unknown; onRetry?: () => void; title?: string; className?: string; back?: { href: string; label: string } }) {
  const gone = !!back && isNotFound(error);
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-2xl border border-danger/25 bg-danger/5 px-6 py-12 text-center", className)}>
      <AlertTriangle className="mb-3 size-6 text-danger" />
      <h3 className="text-[15px] font-medium">{title}</h3>
      <p className="mt-1 max-w-md text-[13px] text-muted">{errorMessage(error)}</p>
      {gone ? (
        <Button asChild variant="secondary" size="sm" className="mt-4">
          <Link href={back.href}>
            <ArrowLeft /> {back.label}
          </Link>
        </Button>
      ) : (
        onRetry && (
          <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
            <RefreshCw /> Try again
          </Button>
        )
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
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
    <section className={cn("rounded-2xl border border-border bg-surface shadow-lift", className)} {...p}>
      {children}
    </section>
  );
}

export function PanelHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5", className)}>
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "danger" | "warning" | "success" }) {
  return (
    <div>
      <div className="label text-[10.5px] text-subtle">{label}</div>
      <div className={cn("display-md tabular mt-1.5 text-[2rem]", tone === "danger" && "text-danger", tone === "warning" && "text-warning", tone === "success" && "text-success")}>
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-subtle">{sub}</div>}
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
  return <kbd className="timecode rounded-md border border-border-strong bg-surface px-1.5 py-0.5 text-[10.5px] text-muted">{children}</kbd>;
}

export { Skeleton };

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface-3 text-[11px] font-semibold text-foreground", className)} aria-hidden>
      {initials}
    </span>
  );
}
