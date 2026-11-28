"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { Bell, Check, ChevronsUpDown, ChevronRight, Loader2, LogOut, Menu, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Popover, PopoverAnchor, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui/menus";
import { api, errorMessage } from "@/lib/api";
import { NAV, ROLE_LABELS } from "@/lib/constants";
import { useSession, useWsMutation, useWsQuery } from "@/lib/session";
import type { Dashboard, Job, Notification, SearchHit, WorkspaceContext } from "@/lib/types";
import { cn, relativeTime } from "@/lib/utils";
import { Wordmark } from "@/components/brand/logo";
import { Avatar, CrumbProvider, Kbd, useCrumbLabel } from "./page-bits";
import { ConfirmProvider } from "./confirm";

/* ================================================================ Create workspace */
const wsSchema = z.object({ name: z.string().trim().min(2, "Use at least 2 characters").max(120) });
function CreateWorkspaceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const { switchWorkspace } = useSession();
  const form = useForm<z.infer<typeof wsSchema>>({ resolver: zodResolver(wsSchema), defaultValues: { name: "" } });
  const [busy, setBusy] = useState(false);
  const submit = form.handleSubmit(async (v) => {
    setBusy(true);
    try {
      const ctx = await api.post<WorkspaceContext>("/workspaces", v);
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success(`Workspace “${ctx.workspace.name}” created`);
      onOpenChange(false);
      form.reset();
      switchWorkspace(ctx.workspace.id);
    } catch (e) {
      form.setError("name", { message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Create workspace</DialogTitle>
            <DialogDescription>Workspaces keep clients, media and rights records fully separate.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field label="Workspace name" htmlFor="ws-name" error={form.formState.errors.name?.message}>
              <Input id="ws-name" autoFocus placeholder="e.g. Northlight Media" {...form.register("name")} aria-invalid={!!form.formState.errors.name} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              Create workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================ Sidebar */
function WorkspaceSwitcher() {
  const { workspace, workspaces, switchWorkspace, role } = useSession();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="pressable flex w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-left transition-[border-color,background-color,transform] duration-150 hover:border-border-strong hover:bg-surface-2 data-[state=open]:border-border-strong" aria-label="Switch workspace">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent font-display text-[11px] font-bold text-on-accent">{workspace.name.slice(0, 2).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{workspace.name}</span>
              <span className="block truncate text-[11px] text-subtle">{ROLE_LABELS[role]}</span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 text-subtle" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((m) => (
            <DropdownMenuItem key={m.workspace.id} onSelect={() => m.workspace.id !== workspace.id && switchWorkspace(m.workspace.id)}>
              <span className="grid size-5 place-items-center rounded bg-accent/15 font-display text-[9px] font-bold text-accent">{m.workspace.name.slice(0, 2).toUpperCase()}</span>
              <span className="flex-1 truncate">{m.workspace.name}</span>
              {m.workspace.id === workspace.id && <Check className="!text-accent" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus /> Create workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}

function JobsIndicator() {
  const { data } = useWsQuery<Job[]>(["jobs", "active"], "/jobs?status=queued,running&limit=20", { refetchInterval: (q) => ((q.state.data?.length ?? 0) > 0 ? 2500 : 12_000) });
  if (!data?.length) return null;
  const running = data.find((j) => j.status === "running") ?? data[0]!;
  return (
    <Link href="/media?tab=jobs" className="relative block overflow-hidden rounded-xl border border-blue/20 bg-blue/[0.05] p-3 transition-colors hover:border-blue/35">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-[cf-scan_2.4s_linear_infinite] bg-gradient-to-r from-transparent via-blue/10 to-transparent" />
      <div className="relative flex items-center gap-2 text-xs">
        <Loader2 className="size-3.5 animate-spin text-blue [animation-duration:700ms]" />
        <span className="font-medium">{data.length} background job{data.length > 1 ? "s" : ""}</span>
      </div>
      <div className="relative mt-1.5 truncate font-mono text-[10.5px] text-muted">{running.stage || "Working"}{running.asset_title ? ` · ${running.asset_title}` : ""}</div>
      <Progress value={running.progress} tone="blue" className="relative mt-2 h-1" />
    </Link>
  );
}

const NAV_GROUPS = ["Create", "Release", "Workspace"] as const;

function SidebarNav({ onNavigate, layoutId }: { onNavigate?: () => void; layoutId: string }) {
  const pathname = usePathname();
  const { data: dash } = useWsQuery<Dashboard>(["dashboard"], "/dashboard", { refetchInterval: 30_000 });
  const badge: Record<string, number> = {
    "/rights": dash?.pending_licences.length ?? 0,
    "/distribution": dash?.pending_exports.length ?? 0,
  };
  return (
    <nav aria-label="Main" className="space-y-5">
      <LayoutGroup id={layoutId}>
        {NAV_GROUPS.map((group) => (
          <div key={group}>
            <div className="eyebrow mb-1.5 px-2.5 text-[10px] text-subtle">{group}</div>
            <div className="space-y-0.5">
              {NAV.filter((n) => n.group === group).map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(href + "/");
                const n = badge[href] ?? 0;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative isolate flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors duration-150",
                      active ? "text-foreground" : "text-muted hover:bg-surface-2/70 hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-active"
                        aria-hidden
                        transition={{ type: "spring", duration: 0.34, bounce: 0 }}
                        className="absolute inset-0 -z-10 rounded-lg border border-border-strong/60 bg-surface-3 shadow-[0_1px_0_0_rgb(255_255_255/0.04)_inset]"
                      >
                        <span className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent" />
                      </motion.span>
                    )}
                    <Icon className={cn("size-4 shrink-0 transition-colors duration-150", active ? "text-accent" : "text-subtle group-hover:text-muted")} />
                    <span className="flex-1 truncate">{label}</span>
                    {n > 0 && <span className="tabular grid h-5 min-w-5 place-items-center rounded-full bg-warning/15 px-1.5 font-mono text-[10.5px] font-semibold text-warning">{n}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </LayoutGroup>
    </nav>
  );
}

function SidebarContent({ onNavigate, layoutId }: { onNavigate?: () => void; layoutId: string }) {
  const { user, logout } = useSession();
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <Link href="/dashboard" onClick={onNavigate} className="flex items-center px-1 pt-1" aria-label="CLIPFORGE overview">
        <Wordmark />
      </Link>
      <WorkspaceSwitcher />
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pt-1">
        <SidebarNav onNavigate={onNavigate} layoutId={layoutId} />
      </div>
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
  rights: "Rights & Licences",
  distribution: "Distribution",
  analytics: "Analytics",
  team: "Team",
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
          <ChevronRight className="size-3.5 shrink-0 text-subtle/70" />
          <span className="truncate font-medium">{crumb ?? "…"}</span>
        </>
      )}
    </nav>
  );
}

function GlobalSearch() {
  const { wid } = useSession();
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
    queryKey: ["ws", wid, "search", debounced],
    queryFn: () => api.get<SearchHit[]>(`/workspaces/${wid}/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  });
  useEffect(() => setActive(0), [data]);

  const go = (hit: SearchHit) => {
    setOpen(false);
    setQ("");
    router.push(hit.href);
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
              aria-label="Search projects, media, clips and licences"
              placeholder="Search projects, media, licences…"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-9 pr-14 text-sm placeholder:text-subtle transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-strong focus:border-accent/70 focus:bg-surface-2 focus:outline-none focus:ring-[3px] focus:ring-accent/15"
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
                <Badge tone="neutral" className="w-16 shrink-0 justify-center font-mono text-[10.5px] uppercase tracking-[0.06em]">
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
  const { wid } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: unread } = useWsQuery<{ count: number }>(["notifications", "count"], "/notifications/unread-count", { refetchInterval: 20_000 });
  const { data: items, isLoading } = useWsQuery<Notification[]>(["notifications", "list"], open ? "/notifications?limit=25" : null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["ws", wid, "notifications"] });
  const markAll = useWsMutation(async (w) => api.post(`/workspaces/${w}/notifications/read-all`), { invalidate: [["notifications"]] });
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
                if (!n.read_at) await api.post(`/workspaces/${wid}/notifications/${n.id}/read`).catch(() => undefined);
                refresh();
                setOpen(false);
                if (n.link) router.push(n.link);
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
        <b>Confirm your email address</b> <span className="text-muted">so you can recover your account. We sent a link to {user.email}.</span>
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
  const { user, logout, role } = useSession();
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
          <Badge tone="accent" className="mt-2">
            {ROLE_LABELS[role]}
          </Badge>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">Workspace settings</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/team">Team &amp; roles</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem danger onSelect={() => logout()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Live UTC timecode. Licence windows and expiry are evaluated in UTC, so this is the clock that matters. */
function UtcClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mm = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return (
    <Tooltip content="Current time in UTC. Licence windows and expiry dates are checked in UTC.">
      <span tabIndex={0} className="tabular hidden items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-muted xl:inline-flex">
        <span className="cf-tally size-1.5 rounded-full bg-danger" aria-hidden />
        UTC {hh}:{mm}:{ss}
      </span>
    </Tooltip>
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
        <a href="#main" className="sr-only z-[100] rounded bg-accent px-3 py-2 text-on-accent focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to content
        </a>
        <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
          <aside className="sticky top-0 hidden h-screen border-r border-border bg-[linear-gradient(180deg,var(--surface),var(--bg)_40%)] lg:block">
            <SidebarContent layoutId="sidebar-desktop" />
          </aside>
          <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/65 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:duration-300 lg:hidden" />
              <DialogPrimitive.Content aria-label="Navigation" className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-surface shadow-pop ease-[var(--ease-drawer)] data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=closed]:duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=open]:duration-[360ms] lg:hidden">
                <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
                <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-md p-1 text-muted hover:bg-surface-2">
                  <X className="size-4" />
                </button>
                <SidebarContent onNavigate={() => setMobileOpen(false)} layoutId="sidebar-mobile" />
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <div className="flex min-h-screen min-w-0 flex-col">
            <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 lg:px-8">
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
                <Menu />
              </Button>
              <div className="hidden min-w-0 flex-1 md:block">
                <Breadcrumbs />
              </div>
              <div className="flex min-w-0 flex-1 justify-end md:flex-none md:basis-[28rem]">
                <GlobalSearch />
              </div>
              <UtcClock />
              <NotificationsMenu />
              <ProfileMenu />
            </div>
            <VerifyBanner />
            <main id="main" className={cn("mx-auto w-full flex-1 px-4 py-6 lg:px-8 lg:py-9", wide ? "max-w-[1600px]" : "max-w-[1320px]")}>
              {children}
            </main>
          </div>
        </div>
      </ConfirmProvider>
    </CrumbProvider>
  );
}
