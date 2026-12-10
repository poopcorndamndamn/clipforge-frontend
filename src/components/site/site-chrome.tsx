"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { getLenis } from "@/components/site/landing/motion";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "CLIPFORGE";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
export const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1"; // true only in the GitHub Pages build (scripts/build-pages.mjs)

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/security", label: "Security" },
  { href: "/#pilot", label: "Pilot" },
  { href: "/contact", label: "Contact" },
];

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
  const pill = "rounded-full border border-border bg-background/80 backdrop-blur-[6px]";

  return (
    <>
      <header className={cn("fixed inset-x-0 top-0 z-50 transition-colors duration-300", theme === "paper" && !open && "paper !bg-transparent")}>
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center gap-3 px-4 md:px-6">
          <Link href="/" className={cn(pill, "flex h-10 items-center gap-2 pl-2 pr-3.5 text-foreground")} aria-label={`${COMPANY} home`}>
            <Logo size={22} />
            <span className="font-[family-name:var(--font-display)] text-[15px] font-bold tracking-[-0.02em]">CLIPFORGE</span>
          </Link>
          <nav aria-label="Primary" className={cn(pill, "mx-auto hidden h-10 items-center px-1.5 lg:flex")}>
            {NAV.map((n) => (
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
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV.map((n, i) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="group flex items-baseline gap-4 border-b border-border py-4 [animation:fade-up_500ms_var(--ease-out)_both]" style={{ animationDelay: `${i * 50}ms` }}>
                <span className="timecode text-[12px] text-subtle">0{i + 1}</span>
                <span className="display text-[clamp(2.4rem,11vw,4rem)] transition-colors group-hover:text-accent">{n.label}</span>
              </Link>
            ))}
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
      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 pb-10 pt-16 md:grid-cols-[1.6fr_1fr_1fr_1fr] md:px-8">
        <div className="space-y-4">
          <p className="max-w-xs text-[14px] leading-relaxed text-muted">Turn hour-long video into short-form clips: transcripts, ranked moments, captions, reframing and MP4 exports.</p>
          <p className="label flex items-center gap-2 text-subtle">
            <span className="rec-dot" /> Record · Cut · Ship
          </p>
        </div>
        <FooterCol title="Product" links={[["How it works", "/#how-it-works"], ["Features", "/#features"], ["Pilot programme", "/#pilot"], ["FAQ", "/#faq"]]} />
        <FooterCol title="Trust" links={[["Security", "/security"], ["Privacy", "/privacy"], ["Terms", "/terms"]]} />
        <FooterCol title="Company" links={[["Contact", "/contact"], ["Sign in", "/login"], ["Create account", "/register"]]} />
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
