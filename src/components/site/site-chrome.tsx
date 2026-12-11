"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { getLenis } from "@/components/site/landing/motion";
import { CHAPTERS, type SitePage, USE_CASES } from "@/components/site/product/pages";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "CLIPFORGE";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
export const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1"; // true only in the GitHub Pages build (scripts/build-pages.mjs)

// Top-level links beside the Product and Use cases menus.
const LINKS = [
  { href: "/security", label: "Security" },
  { href: "/#pilot", label: "Pilot" },
  { href: "/contact", label: "Contact" },
];
const MENUS: { label: string; items: SitePage[]; more: { href: string; label: string }; numbered: boolean }[] = [
  { label: "Product", items: CHAPTERS, more: { href: "/#how-it-works", label: "How it works" }, numbered: true },
  { label: "Use cases", items: USE_CASES, more: { href: "/use-cases", label: "All use cases" }, numbered: false },
];

/** A header menu: opens on hover with a fine pointer, or on click/Enter; Escape or a click outside closes it. */
function NavMenu({ label, items, more, numbered }: (typeof MENUS)[number]) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef(0);
  const hoverOpenedAt = useRef(0);
  const id = `menu-${label.toLowerCase().replace(/\s+/g, "-")}`;
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const fine = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const here = items.some((i) => pathname === i.href);
  return (
    <div
      ref={root}
      className="relative"
      onPointerEnter={() => {
        window.clearTimeout(closeTimer.current);
        if (fine() && !open) {
          hoverOpenedAt.current = Date.now();
          setOpen(true);
        }
      }}
      onPointerLeave={() => {
        if (fine()) closeTimer.current = window.setTimeout(() => setOpen(false), 140);
      }}
      onBlur={(e) => !root.current?.contains(e.relatedTarget as Node) && setOpen(false)}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        // a click that lands just after hover opened the menu should not shut it again
        onClick={() => setOpen((o) => (o && Date.now() - hoverOpenedAt.current < 500 ? true : !o))}
        className={cn("flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] transition-colors hover:bg-surface-2 hover:text-foreground", open || here ? "text-foreground" : "text-muted")}
      >
        {label}
        <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} />
      </button>
      <div id={id} hidden={!open} className="absolute left-1/2 top-[calc(100%+12px)] w-[440px] -translate-x-1/2 rounded-[22px] border border-border bg-background p-2 shadow-pop [animation:fade-up_220ms_var(--ease-out)_both]">
        <ul>
          {items.map((it, i) => (
            <li key={it.href}>
              <Link href={it.href} aria-current={pathname === it.href ? "page" : undefined} className="group flex gap-3 rounded-[14px] px-3 py-2.5 transition-colors hover:bg-surface-2">
                {numbered && <span className="timecode mt-0.5 text-[11px] text-subtle">0{i + 1}</span>}
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[14px] font-medium text-foreground">
                    {it.label}
                    {pathname === it.href && <span aria-hidden className="size-1.5 rounded-full bg-accent" />}
                  </span>
                  <span className="block text-[12.5px] leading-snug text-muted">{it.blurb}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={more.href} className="mt-1 flex items-center justify-between rounded-[14px] border-t border-border px-3 pb-1.5 pt-3 text-[13px] text-muted transition-colors hover:text-foreground">
          {more.label}
          <ArrowUpRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

/** Which kind of section is under the header right now: sections declare data-header="paper" or "dark". */
function useHeaderTheme(pathname: string): "dark" | "paper" {
  const [theme, setTheme] = useState<"dark" | "paper">("dark");
  useEffect(() => {
    const probe = () => {
      const el = document.elementsFromPoint(window.innerWidth / 2, 36).find((n) => n instanceof HTMLElement && n.closest("[data-header]") && !n.closest("header"));
      const zone = el?.closest<HTMLElement>("[data-header]");
      setTheme(zone?.dataset.header === "paper" ? "paper" : "dark");
    };
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(probe);
    };
    probe();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);
  return theme;
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const theme = useHeaderTheme(pathname);
  useEffect(() => setOpen(false), [pathname]);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // While the menu is open: the page behind it can't scroll or take focus, Escape closes it, and focus comes back to the toggle.
  useEffect(() => {
    if (!open) return;
    const toggle = toggleRef.current;
    const behind = Array.from(document.querySelectorAll<HTMLElement>("#content, footer"));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    getLenis()?.stop();
    behind.forEach((el) => (el.inert = true));
    document.querySelector<HTMLElement>("#site-menu a")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      getLenis()?.start();
      behind.forEach((el) => (el.inert = false));
      if (toggle && document.activeElement && (document.activeElement === document.body || document.getElementById("site-menu")?.contains(document.activeElement))) toggle.focus();
    };
  }, [open]);
  // The GitHub Pages copy of the site has no server behind it, so it does not ask who is signed in.
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: 60_000, enabled: !STATIC_SITE });
  const signedIn = !!me.data;
  const pill = "rounded-full border border-border bg-background/95"; // no backdrop blur: it costs the GPU on every scroll frame

  return (
    <>
      <header className={cn("fixed inset-x-0 top-0 z-50 transition-colors duration-300", theme === "paper" && !open && "paper !bg-transparent")}>
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center gap-3 px-4 md:px-6">
          <Link href="/" className={cn(pill, "flex h-10 items-center gap-2 pl-2 pr-3.5 text-foreground")} aria-label={`${COMPANY} home`}>
            <Logo size={22} />
            <span className="font-[family-name:var(--font-display)] text-[15px] font-bold tracking-[-0.02em]">CLIPFORGE</span>
          </Link>
          <nav aria-label="Primary" className={cn(pill, "mx-auto hidden h-10 items-center px-1.5 lg:flex")}>
            {MENUS.map((m) => (
              <NavMenu key={m.label} {...m} />
            ))}
            {LINKS.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-full px-3.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-surface-2 hover:text-foreground">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-2 md:flex lg:ml-0">
            {signedIn ? (
              <Button asChild variant="primary" size="sm" className="h-10 px-4">
                <Link href="/dashboard">Open app</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm" className={cn(pill, "h-10 px-4 text-foreground")}>
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild variant="primary" size="sm" className="h-10 px-4">
                  <Link href="/register">Create account</Link>
                </Button>
              </>
            )}
          </div>
          <Button
            ref={toggleRef}
            variant="ghost"
            className={cn(pill, "ml-auto h-10 gap-2 px-4 text-foreground md:ml-0 lg:hidden")}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <span className="label text-[11px]">{open ? "Close" : "Menu"}</span>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </header>

      {/* full-screen menu for small screens */}
      <div id="site-menu" hidden={!open} data-lenis-prevent className="fixed inset-0 z-40 overflow-y-auto bg-background lg:hidden">
        <div className="flex min-h-full flex-col px-5 pb-8 pt-28">
          <nav aria-label="Mobile" className="flex flex-col gap-8">
            {MENUS.map((m) => (
              <div key={m.label}>
                <p className="label text-subtle">{m.label}</p>
                <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
                  {m.items.map((it, i) => (
                    <li key={it.href}>
                      <Link href={it.href} onClick={() => setOpen(false)} className="group flex items-baseline gap-3 border-b border-border py-3 [animation:fade-up_500ms_var(--ease-out)_both]" style={{ animationDelay: `${i * 40}ms` }}>
                        {m.numbered && <span className="timecode text-[11px] text-subtle">0{i + 1}</span>}
                        <span className="display-md text-[clamp(1.6rem,7vw,2.2rem)] transition-colors group-hover:text-accent">{it.label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <ul>
              {LINKS.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} onClick={() => setOpen(false)} className="group block border-b border-border py-3">
                    <span className="display text-[clamp(2.2rem,10vw,3.4rem)] transition-colors group-hover:text-accent">{n.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto flex gap-2 pt-10">
            {signedIn ? (
              <Button asChild variant="primary" size="lg" className="flex-1">
                <Link href="/dashboard">Open app</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="outline" size="lg" className="flex-1">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild variant="primary" size="lg" className="flex-1">
                  <Link href="/register">Create account</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer data-header="dark" className="relative overflow-hidden border-t border-border/60">
      <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-10 px-5 pb-10 pt-16 md:grid-cols-[1.6fr_1fr_1fr_1fr_1fr] md:px-8">
        <div className="col-span-2 space-y-4 md:col-span-1">
          <p className="max-w-xs text-[14px] leading-relaxed text-muted">Turn hour-long video into short-form clips: transcripts, ranked moments, captions, reframing and MP4 exports.</p>
          <p className="label flex items-center gap-2 text-subtle">
            <span className="rec-dot" /> Record · Cut · Ship
          </p>
        </div>
        <FooterCol title="Product" links={CHAPTERS.map((c) => [c.label, c.href] as [string, string])} />
        <FooterCol title="Use cases" links={USE_CASES.map((c) => [c.label, c.href] as [string, string])} />
        <FooterCol title="Trust" links={[["Security", "/security"], ["Privacy", "/privacy"], ["Terms", "/terms"]]} />
        <FooterCol title="Company" links={[["Pilot programme", "/#pilot"], ["FAQ", "/#faq"], ["Contact", "/contact"], ["Sign in", "/login"]]} />
      </div>
      <div aria-hidden className="mx-auto max-w-[1400px] select-none overflow-hidden px-3 md:px-5">
        <div className="display flex items-center justify-center gap-[0.04em] whitespace-nowrap text-[clamp(3.4rem,15.6vw,15.4rem)] leading-[0.8] tracking-[-0.06em]">
          CLIPF
          <Logo className="size-[0.72em] text-foreground" />
          RGE
        </div>
      </div>
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs text-subtle md:px-8">
        <span suppressHydrationWarning>
          © {new Date().getFullYear()} {COMPANY}. All rights reserved.
        </span>
        <Link href="/contact" className="inline-flex items-center gap-1 hover:text-foreground">
          Request a pilot <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="label mb-4 text-subtle">{title}</h2>
      <ul className="space-y-2.5">
        {links.map(([l, h]) => (
          <li key={l}>
            <Link href={h} className="text-[14px] text-muted transition-colors hover:text-foreground">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
