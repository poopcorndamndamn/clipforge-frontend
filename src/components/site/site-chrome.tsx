"use client";

import { useQuery } from "@tanstack/react-query";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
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

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  // The GitHub Pages copy of the site has no server behind it, so it does not ask who is signed in.
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: 60_000, enabled: !STATIC_SITE });
  const signedIn = !!me.data;

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/55 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${COMPANY} home`}>
          <Logo />
          <span className="display-md text-[20px] tracking-[0.02em]">CLIPFORGE</span>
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
                <Link href="/register">Create account</Link>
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
                  <Link href="/register">Create account</Link>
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
    <footer className="relative border-t border-border/60 bg-background/70">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <Logo size={24} />
            <span className="display-md text-[18px] tracking-[0.02em]">CLIPFORGE</span>
          </div>
          <p className="max-w-xs text-[13px] leading-relaxed text-muted">Turn hour-long video into short-form clips: transcripts, AI-ranked moments, captions and MP4 exports.</p>
        </div>
        <FooterCol title="Product" links={[["How it works", "/#how-it-works"], ["Features", "/#features"], ["Pilot programme", "/#pilot"], ["FAQ", "/#faq"]]} />
        <FooterCol title="Trust" links={[["Security", "/security"], ["Privacy", "/privacy"], ["Terms", "/terms"]]} />
        <FooterCol title="Company" links={[["Contact", "/contact"], ["Sign in", "/login"], ["Create account", "/register"]]} />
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
      <h2 className="timecode mb-3 text-[11px] uppercase text-subtle">{title}</h2>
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
