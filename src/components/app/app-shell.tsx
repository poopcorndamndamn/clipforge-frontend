"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Bell, ChevronRight, Loader2, LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Wordmark } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverAnchor, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui/menus";
import { api, errorMessage } from "@/lib/api";
import { NAV } from "@/lib/constants";
import { useApiMutation, useApiQuery, useSession } from "@/lib/session";
import type { Job, Notification, SearchHit } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { Avatar, CrumbProvider, Kbd, useCrumbLabel } from "./page-bits";
import { ConfirmProvider } from "./confirm";
import { LocalWorkIndicator } from "./local-work-indicator";
import { internalPath } from "./safe-links";


/* ================================================================ Sidebar */
function JobsIndicator() {
  const { data } = useApiQuery<Job[]>(["jobs", "active"], "/jobs?status=queued,running&limit=20", { refetchInterval: (q) => ((q.state.data?.length ?? 0) > 0 ? 2500 : 12_000) });
  if (!data?.length) return null;
  const running = data.find((j) => j.status === "running") ?? data[0]!;
  return (
    <Link href="/media?tab=jobs" className="block rounded-xl border border-border bg-surface-2/60 p-3 transition-colors hover:border-border-strong">
      <div className="flex items-center gap-2 text-xs">
        <Loader2 className="size-3.5 animate-spin text-blue" />
        <span className="font-medium">{data.length} background job{data.length > 1 ? "s" : ""}</span>
      </div>
      <div className="mt-1.5 truncate text-[11px] text-muted">{running.stage || "Working"}{running.asset_title ? ` · ${running.asset_title}` : ""}</div>
      <Progress value={running.progress} tone="blue" className="mt-2 h-1" />
    </Link>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="space-y-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex h-9 items-center gap-2.5 rounded-full px-3 text-[13.5px] font-medium transition-colors",
              active ? "bg-surface-3 text-foreground" : "text-muted hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4 shrink-0", active ? "text-foreground" : "text-subtle group-hover:text-muted")} />
            <span className="flex-1 truncate">{label}</span>
            {active && <span aria-hidden className="size-1.5 rounded-full bg-accent" />}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useSession();
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <Link href="/dashboard" className="flex items-center px-2 pt-2 pb-1" aria-label="Hilitr overview">
        <Wordmark size={22} />
      </Link>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarNav onNavigate={onNavigate} />
      </div>
      <LocalWorkIndicator />
      <JobsIndicator />
      <div className="flex items-center gap-2.5 border-t border-border px-1 pt-3">
        <Avatar name={user.name} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{user.name}</div>
          <div className="truncate text-[11px] text-subtle">{user.email}</div>
        </div>
        <Tooltip content="Sign out">
          <Button variant="ghost" size="icon-sm" onClick={() => logout()} aria-label="Sign out">
            <LogOut />
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}

/* ================================================================ Topbar */
const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Overview",
  projects: "Projects",
  media: "Media Library",
  editor: "Clip Editor",
  exports: "Exports",
  planner: "Post planner",
  agents: "Agents",
  settings: "Settings",
};

function Breadcrumbs() {
  const pathname = usePathname();
  const crumb = useCrumbLabel();
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) return <span className="text-sm font-medium">Overview</span>;
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
      <Link href={`/${parts[0]}`} className={cn("shrink-0", parts.length > 1 ? "text-muted hover:text-foreground" : "font-medium")}>
        {SEGMENT_LABELS[parts[0]!] ?? parts[0]}
      </Link>
      {parts.length > 1 && (
        <>
          <ChevronRight className="size-3.5 shrink-0 text-subtle" />
          <span className="truncate font-medium">{crumb ?? "…"}</span>
        </>
      )}
    </nav>
  );
}

function GlobalSearch() {
  const { user } = useSession();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag))) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { data, isFetching } = useQuery({
    queryKey: ["u", user.id, "search", debounced],
    queryFn: () => api.get<SearchHit[]>(`/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  });
  useEffect(() => setActive(0), [data]);

  const go = (hit: SearchHit) => {
    setOpen(false);
    setQ("");
    const to = internalPath(hit.href);
    if (to) router.push(to);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!data?.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, data.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    }
    if (e.key === "Enter" && data[active]) go(data[active]!);
  };

  return (
    <Popover open={open && q.trim().length >= 2} onOpenChange={setOpen}>
      <div className="relative w-full max-w-md">
        <PopoverAnchor asChild>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => (setQ(e.target.value), setOpen(true))}
              onFocus={() => setOpen(true)}
              onKeyDown={onKeyDown}
              role="combobox"
              aria-expanded={open}
              aria-controls="global-search-results"
              aria-label="Search projects, media and clips"
              placeholder="Search projects, media, clips…"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-14 text-sm placeholder:text-subtle hover:border-border-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 sm:block">
              <Kbd>/</Kbd>
            </span>
          </div>
        </PopoverAnchor>
      </div>
      <PopoverContent align="start" className="w-[min(28rem,calc(100vw-2rem))]" onOpenAutoFocus={(e) => e.preventDefault()}>
        <ul id="global-search-results" role="listbox" className="max-h-80 overflow-y-auto p-1">
          {isFetching && !data && <li className="px-3 py-6 text-center text-xs text-muted">Searching…</li>}
          {data?.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted">No results for “{debounced}”</li>}
          {data?.map((h, i) => (
            <li key={h.type + h.id} role="option" aria-selected={i === active}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={() => go(h)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", i === active && "bg-surface-3")}
              >
                <Badge tone="neutral" className="w-16 shrink-0 justify-center">
                  {h.type}
                </Badge>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{h.title}</span>
                  <span className="block truncate text-xs text-muted">{h.subtitle}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function NotificationsMenu() {
  const { user } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: unread } = useApiQuery<{ count: number }>(["notifications", "count"], "/notifications/unread-count", { refetchInterval: 20_000 });
  const { data: items, isLoading } = useApiQuery<Notification[]>(["notifications", "list"], open ? "/notifications?limit=25" : null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["u", user.id, "notifications"] });
  const markAll = useApiMutation(async () => api.post("/notifications/read-all"), { invalidate: [["notifications"]] });
  const sev: Record<string, string> = { critical: "bg-danger", warning: "bg-warning", info: "bg-blue" };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content="Notifications">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Notifications${unread?.count ? `, ${unread.count} unread` : ""}`} className="relative">
            <Bell />
            {!!unread?.count && <span className="tabular absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent">{unread.count > 9 ? "9+" : unread.count}</span>}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))]">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold">Notifications</h2>
          <Button variant="ghost" size="sm" disabled={!unread?.count} onClick={() => markAll.mutate()}>
            Mark all read
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {isLoading && <div className="p-6 text-center text-xs text-muted">Loading…</div>}
          {items?.length === 0 && <div className="p-8 text-center text-[13px] text-muted">You&apos;re all caught up.</div>}
          {items?.map((n) => (
            <button
              key={n.id}
              className={cn("flex w-full gap-3 border-b border-border/60 px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-3", !n.read_at && "bg-accent/[0.04]")}
              onClick={async () => {
                if (!n.read_at) await api.post(`/notifications/${n.id}/read`).catch(() => undefined);
                refresh();
                setOpen(false);
                const to = internalPath(n.link);
                if (to) router.push(to);
              }}
            >
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-border-strong" : (sev[n.severity] ?? "bg-blue"))} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium leading-snug">{n.title}</span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.body}</span>}
                <span className="mt-1 block text-[11px] text-subtle">{relativeTime(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function VerifyBanner() {
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (user.email_verified || dismissed) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-warning/25 bg-warning/[0.08] px-4 py-2 text-[13px] lg:px-8">
      <span className="min-w-0 flex-1">
        <b>Confirm your email address</b> {/* A phone shows the first line only; the rest is still read out, and the address is in Settings. */}
        <span className="text-muted max-sm:sr-only">so you can recover your account. We sent a link to {user.email}.</span>
      </span>
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api.post<{ email_configured: boolean }>("/auth/resend-verification");
            toast[r.email_configured ? "success" : "warning"](r.email_configured ? "Confirmation email sent" : "Email delivery isn't configured on this server yet");
          } catch (e) {
            toast.error(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Resend
      </Button>
      <button aria-label="Dismiss" className="rounded p-1 text-muted hover:bg-surface-2" onClick={() => setDismissed(true)}>
        <X className="size-4" />
      </button>
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useSession();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label="Account menu" className="rounded-full transition-opacity hover:opacity-90">
          <Avatar name={user.name} className="size-8" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <div className="px-2.5 py-2">
          <div className="text-[13px] font-medium">{user.name}</div>
          <div className="truncate text-xs text-muted">{user.email}</div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">Account settings</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem danger onSelect={() => logout()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ================================================================ Shell */
export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setMobileOpen(false), [pathname]);
  const wide = useMemo(() => pathname.startsWith("/editor/"), [pathname]);

  return (
    <CrumbProvider>
      <ConfirmProvider>
        <a href="#main" className="sr-only z-[100] rounded-full bg-foreground px-4 py-2 text-background focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to content
        </a>
        <div className="app-calm relative min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
          <aside className="sticky top-0 hidden h-screen border-r border-border bg-surface lg:block">
            <SidebarContent />
          </aside>
          <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:hidden" />
              <DialogPrimitive.Content aria-label="Navigation" className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-background shadow-pop data-[state=open]:animate-in data-[state=open]:slide-in-from-left lg:hidden">
                <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
                <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-md p-1 text-muted hover:bg-surface-2">
                  <X className="size-4" />
                </button>
                <SidebarContent onNavigate={() => setMobileOpen(false)} />
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="flex min-h-screen min-w-0 flex-col">
            <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background px-4 lg:px-8">
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
                <Menu />
              </Button>
              <div className="hidden min-w-0 flex-1 md:block">
                <Breadcrumbs />
              </div>
              <div className="flex min-w-0 flex-1 justify-end md:flex-none md:basis-[28rem]">
                <GlobalSearch />
              </div>
              <NotificationsMenu />
              <ProfileMenu />
            </div>
            <VerifyBanner />
            <main id="main" className={cn("mx-auto w-full flex-1 px-4 py-6 lg:px-8 lg:py-8", wide ? "max-w-[1600px]" : "max-w-[1320px]")}>
              {children}
            </main>
          </div>
        </div>
      </ConfirmProvider>
    </CrumbProvider>
  );
}
