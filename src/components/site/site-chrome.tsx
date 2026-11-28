"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo, Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { RollText } from "@/components/site/landing/roll-text";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "CLIPFORGE";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

/** Kept for existing imports; the mark lives in components/brand/logo. */
export { Logo };

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/security", label: "Security" },
  { href: "/#pilot", label: "Pilot" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: 60_000 });
  const signedIn = !!me.data;

  return (
    // Solid (not backdrop-blurred) bar: a scrolling backdrop-filter repaints every frame.
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color] duration-300 ease-out",
        scrolled || open ? "border-border bg-background/95" : "border-transparent bg-background/0",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 md:px-8">
        <Link href="/" className="pressable" aria-label={`${COMPANY} home`}>
          <Wordmark />
        </Link>
        <nav aria-label="Primary" className="ml-6 hidden items-center gap-0.5 md:flex">
          {NAV.map((n) => {
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "roll-trigger group relative rounded-md px-3 py-1.5 text-[13.5px] transition-colors duration-150",
                  active ? "text-foreground" : "text-muted hover:text-foreground",
                )}
              >
                <RollText text={n.label} />
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-3 -bottom-0.5 h-px origin-left bg-accent transition-transform duration-300 ease-[var(--ease-out)]",
                    active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100",
                  )}
                />
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {signedIn ? (
            <Button asChild variant="primary" size="sm" className="rounded-full px-4">
              <Link href="/dashboard">
                Open app <ArrowUpRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="roll-trigger rounded-full">
                <Link href="/login">
                  <RollText text="Sign in" />
                </Link>
              </Button>
              <Button asChild variant="primary" size="sm" className="rounded-full px-4">
                <Link href="/register">Create workspace</Link>
              </Button>
            </>
          )}
        </div>
        <Button variant="ghost" size="icon" className="ml-auto md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      <div className={cn("border-t border-border bg-background px-5 pb-5 pt-3 md:hidden", open ? "block animate-[cf-enter_240ms_var(--ease-out)_both]" : "hidden")}>
        <nav aria-label="Mobile" className="flex flex-col">
          {NAV.map((n, i) => (
            <Link
              key={n.href}
              href={n.href}
              className="font-poster flex items-baseline gap-3 border-b border-border/70 py-3 text-[40px] text-foreground"
            >
              <span className="font-mono text-[11px] font-normal normal-case tracking-normal text-subtle">0{i + 1}</span>
              {n.label}
            </Link>
          ))}
          <div className="mt-5 flex gap-2">
            {signedIn ? (
              <Button asChild variant="primary" className="flex-1">
                <Link href="/dashboard">Open app</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="secondary" className="flex-1">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild variant="primary" className="flex-1">
                  <Link href="/register">Create workspace</Link>
                </Button>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pb-10 pt-16 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:px-8">
        <div className="space-y-4">
          <Wordmark size={26} />
          <p className="max-w-xs text-[13.5px] leading-relaxed text-muted">Rights-aware video repurposing for agencies, podcast networks, distributors and publishers.</p>
        </div>
        <FooterCol title="Product" links={[["How it works", "/#how-it-works"], ["Features", "/#features"], ["Pilot programme", "/#pilot"], ["FAQ", "/#faq"]]} />
        <FooterCol title="Trust" links={[["Security", "/security"], ["Privacy", "/privacy"], ["Terms", "/terms"]]} />
        <FooterCol title="Company" links={[["Contact", "/contact"], ["Sign in", "/login"], ["Create workspace", "/register"]]} />
      </div>
      {/* Oversized outline wordmark as the closing image of every marketing page. */}
      <div aria-hidden className="pointer-events-none select-none px-3 md:px-6">
        <div className="font-poster translate-y-[14%] text-center text-[clamp(80px,22vw,360px)] text-transparent [-webkit-text-stroke:1px_var(--border-strong)]">Clipforge</div>
      </div>
      <div className="relative border-t border-border/70 bg-background px-5 py-5 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-subtle">
          <span>
            © {new Date().getFullYear()} {COMPANY}. All rights reserved.
          </span>
          <span className="font-mono tracking-[0.08em]">NOTHING IS PUBLISHED WITHOUT A HUMAN DECISION</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="eyebrow mb-4 text-subtle">{title}</h2>
      <ul className="space-y-2.5">
        {links.map(([l, h]) => (
          <li key={l}>
            <Link href={h} className="text-[14px] text-muted transition-colors duration-150 hover:text-foreground">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
