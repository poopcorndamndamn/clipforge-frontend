"use client";

import { useQuery } from "@tanstack/react-query";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "CLIPFORGE";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#171a24" stroke="#353b4d" />
      <path d="M9 21.5V10.5l7 4.2 7-4.2v11" fill="none" stroke="#8b7cff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="21.5" r="2" fill="#4c8dff" />
    </svg>
  );
}

const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/security", label: "Security" },
  { href: "/#pilot", label: "Pilot" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: 60_000 });
  const signedIn = !!me.data;

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${COMPANY} home`}>
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">CLIPFORGE</span>
        </Link>
        <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-md px-3 py-1.5 text-[13.5px] text-muted transition-colors hover:text-foreground">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {signedIn ? (
            <Button asChild variant="primary" size="sm">
              <Link href="/dashboard">Open app</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild variant="primary" size="sm">
                <Link href="/register">Create workspace</Link>
              </Button>
            </>
          )}
        </div>
        <Button variant="ghost" size="icon" className="ml-auto md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      <div className={cn("border-t border-border bg-background px-5 py-4 md:hidden", open ? "block" : "hidden")}>
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-md px-2 py-2.5 text-[15px] text-muted hover:text-foreground">
              {n.label}
            </Link>
          ))}
          <div className="mt-3 flex gap-2">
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
    <footer className="border-t border-border bg-surface/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <Logo size={24} />
            <span className="text-[15px] font-semibold">CLIPFORGE</span>
          </div>
          <p className="max-w-xs text-[13px] leading-relaxed text-muted">Rights-aware video repurposing for agencies, podcast networks, distributors and publishers.</p>
        </div>
        <FooterCol title="Product" links={[["How it works", "/#how-it-works"], ["Features", "/#features"], ["Pilot programme", "/#pilot"], ["FAQ", "/#faq"]]} />
        <FooterCol title="Trust" links={[["Security", "/security"], ["Privacy", "/privacy"], ["Terms", "/terms"]]} />
        <FooterCol title="Company" links={[["Contact", "/contact"], ["Sign in", "/login"], ["Create workspace", "/register"]]} />
      </div>
      <div className="border-t border-border/70 px-5 py-5 text-center text-xs text-subtle">
        © {new Date().getFullYear()} {COMPANY}. All rights reserved.
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-subtle">{title}</h2>
      <ul className="space-y-2">
        {links.map(([l, h]) => (
          <li key={l}>
            <Link href={h} className="text-[13.5px] text-muted hover:text-foreground">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
