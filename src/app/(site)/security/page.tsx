import { Database, Eye, FileCheck2, KeyRound, LockKeyhole, ScrollText, ServerCog, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Security", description: "How Hilitr protects your footage and your account." };

const SECTIONS = [
  {
    icon: LockKeyhole,
    title: "Your footage stays on your computer",
    items: [
      "By default your browser reads the video from your disk and does the transcription (Whisper), speaker finding, cropping and rendering on your own GPU and CPU. The video and its audio are not uploaded.",
      "To rank moments and save your clips, the server receives text and numbers: the transcript with timings, silences, clip ranges and edits, and where faces and movement are in the frame. No pictures are sent.",
      "If you choose to upload a video, or import one through the server, it is processed on the servers Hilitr is deployed to, using open-source software. No footage or transcripts are sent to third-party AI services by default.",
      "An optional external transcription provider exists. It is disabled unless the server has credentials AND you switch on external AI processing in your account settings; the setting is labelled as sending data off-machine.",
      "Uploaded files, proxies, thumbnails and exports are private. They are only reachable through the API after authentication, and only by the account that owns them.",
    ],
  },
  {
    icon: KeyRound,
    title: "Accounts and access",
    items: [
      "Passwords are hashed with scrypt, screened against common and personal choices, and never stored or logged in plain text.",
      "Sessions use httpOnly, SameSite cookies. Changing a password or choosing “sign out other devices” invalidates every other session immediately.",
      "Repeated failed sign-ins trigger rate limits and a temporary account lock. Password-reset and email-verification links are signed, time-limited and single-use; reset responses never reveal whether an account exists.",
      "Every project, video, clip and export belongs to one account, and that is enforced on the server for every request. Another user's item returns the same “not found” as one that doesn't exist.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Nothing leaves without you",
    items: [
      "Exports are rendered on request and available only to the account that created them. Download and streaming links require a signed-in session.",
      "Deleting a video or project removes its clips, exports and stored files, and cancels any queued work for it.",
      "Nothing is published automatically. Hilitr produces files for you to download; it never posts to a platform on your behalf.",
    ],
  },
  {
    icon: Database,
    title: "Data protection",
    items: [
      "Data is stored in PostgreSQL and in private object storage (S3-compatible) or on an encrypted volume. Deployers should enable encryption at rest for both; the object-storage integration requests server-side encryption by default.",
      "All traffic is intended to be served over HTTPS; production mode refuses to start without secure cookies and an https public URL. Security headers (HSTS, frame, content-type and referrer policies) are set.",
      "Uploads are validated: file-type allow-list, decoded as real video, size and duration limits, SHA-256 checksum, and generated storage keys so user-supplied filenames are never used as paths.",
      "Deleting a project permanently erases its database records and all of its stored files.",
    ],
  },
  {
    icon: ScrollText,
    title: "Auditability",
    items: [
      "An audit trail records sign-ins, uploads, processing, edits, exports, downloads and deletions, with timestamps and IP addresses.",
      "Every upload stores the uploader, the time and the file's SHA-256, so provenance questions have an answer.",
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
    <div className="mx-auto max-w-4xl px-5 py-16">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-strong">Security overview</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight">Designed so you can answer a client's due-diligence questions</h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-muted">
        Hilitr handles your recordings, some of which belong to your clients. This page describes how the product behaves; where a protection depends on how you deploy it, we say so.
      </p>
      <div className="mt-12 space-y-6">
        {SECTIONS.map(({ icon: Icon, title, items }) => (
          <section key={title} className="rounded-2xl border border-border bg-surface p-6 shadow-lift">
            <h2 className="flex items-center gap-3 text-[18px] font-semibold tracking-tight">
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
          Hilitr has not yet completed a third-party penetration test or a formal compliance certification (such as SOC 2 or ISO 27001). Uploaded files are not scanned for malware. Single sign-on and two-factor authentication are not available yet. If any of these are requirements for your organisation, tell us — it shapes our roadmap, and we'd rather you know now.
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
