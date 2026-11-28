import { Database, Eye, FileCheck2, KeyRound, LockKeyhole, ScrollText, ServerCog, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Security", description: "How CLIPFORGE protects your footage, your rights data and your accounts." };

const SECTIONS = [
  {
    icon: LockKeyhole,
    title: "Your footage stays on your infrastructure",
    items: [
      "Transcription (Whisper), scene detection, topic analysis and rendering run on the servers you deploy to, using open-source software. No footage or transcripts are sent to third-party AI services by default.",
      "An optional external transcription provider exists. It is disabled unless the server has credentials AND a workspace admin switches on external AI processing; the setting is labelled as sending data off-machine.",
      "Source files, proxies, thumbnails and exports are private. They are only reachable through the API after authentication, role and rights checks, or through short-lived signed links that are also rights-checked.",
    ],
  },
  {
    icon: KeyRound,
    title: "Accounts and access",
    items: [
      "Passwords are hashed with scrypt, screened against common and personal choices, and never stored or logged in plain text.",
      "Sessions use httpOnly, SameSite cookies. Changing a password or choosing “sign out other devices” invalidates every other session immediately.",
      "Repeated failed sign-ins trigger rate limits and a temporary account lock. Password-reset and invitation links are signed, time-limited and single-use; reset responses never reveal whether an account exists.",
      "Role-based access control (viewer, editor, rights manager, admin, owner) is enforced on the server for every request. Workspaces are isolated: a user outside a workspace receives the same “not found” as for a workspace that doesn't exist.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Rights controls that can't be bypassed from the browser",
    items: [
      "Licence scope, territory, expiry, permitted use, derivative rights and clip-length caps are evaluated by the server when an export is requested, before and after rendering, at approval, on every download or stream, and on every distribution.",
      "Revoking a licence suspends affected assets, invalidates dependent exports, cancels queued work and flags delivered packages for takedown — in a single transaction.",
      "Nothing is published automatically. Distribution requires an approved export, a fresh rights check for the chosen territory and an explicit human confirmation.",
    ],
  },
  {
    icon: Database,
    title: "Data protection",
    items: [
      "Data is stored in PostgreSQL and in private object storage (S3-compatible) or on an encrypted volume. Deployers should enable encryption at rest for both; the object-storage integration requests server-side encryption by default.",
      "All traffic is intended to be served over HTTPS; production mode refuses to start without secure cookies and an https public URL. Security headers (HSTS, frame, content-type and referrer policies) are set.",
      "Uploads are validated: file-type allow-list, decoded as real video, size and duration limits, SHA-256 checksum, and generated storage keys so user-supplied filenames are never used as paths.",
      "Deleting a workspace permanently erases its database records and all of its stored files.",
    ],
  },
  {
    icon: ScrollText,
    title: "Auditability",
    items: [
      "A tamper-evident trail records who uploaded, processed, edited, approved, downloaded, revoked and invited, with timestamps and IP addresses, and is available to workspace admins.",
      "Every upload stores the ownership declaration with the user and time, and the file's SHA-256, so provenance questions have an answer.",
      "Rendered packages include a rights certificate documenting the licence relied on and the checks passed.",
    ],
  },
  {
    icon: ServerCog,
    title: "Operations",
    items: [
      "Background work is persistent: jobs survive restarts, crashed workers are detected by heartbeat and their jobs resume from the last checkpoint, and outgoing email is queued durably with retries.",
      "Health endpoints report database, storage and queue state for monitoring. Structured request logs carry a request ID that is also returned to the client for support.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-20 md:py-28">
      <p className="eyebrow text-accent">Security overview</p>
      <h1 className="mt-4 font-display text-[clamp(36px,5.2vw,64px)] font-semibold leading-[1] tracking-[-0.04em]">Designed so you can answer a client's due-diligence questions</h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-muted">
        CLIPFORGE handles other people's footage and the contracts that govern it. This page describes how the product behaves; where a protection depends on how you deploy it, we say so.
      </p>
      <div className="mt-12 space-y-6">
        {SECTIONS.map(({ icon: Icon, title, items }) => (
          <section key={title} className="hover-lift rounded-2xl border border-border bg-surface p-6 shadow-lift hover:border-border-strong md:p-8">
            <h2 className="flex items-center gap-3 font-display text-[20px] font-semibold tracking-[-0.02em]">
              <span className="grid size-9 place-items-center rounded-lg border border-border bg-surface-2 text-accent-strong">
                <Icon className="size-[18px]" />
              </span>
              {title}
            </h2>
            <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-muted">
              {items.map((i) => (
                <li key={i} className="flex gap-3">
                  <FileCheck2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>{i}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="mt-6 rounded-2xl border border-warning/25 bg-warning/[0.05] p-6">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <Eye className="size-4 text-warning" /> What we don't claim
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          CLIPFORGE has not yet completed a third-party penetration test or a formal compliance certification (such as SOC 2 or ISO 27001). Uploaded files are not scanned for malware. Single sign-on and two-factor authentication are not available yet. If any of these are requirements for your organisation, tell us — it shapes our roadmap, and we'd rather you know now.
        </p>
      </section>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild variant="primary" size="lg">
          <Link href="/contact">Ask a security question</Link>
        </Button>
        <Button asChild variant="secondary" size="lg">
          <Link href="/privacy">Privacy policy</Link>
        </Button>
      </div>
    </div>
  );
}
