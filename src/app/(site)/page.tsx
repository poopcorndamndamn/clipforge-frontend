import {
  ArrowRight,
  AudioLines,
  Captions,
  ClipboardCheck,
  Crop,
  FileVideo,
  Gauge,
  Layers,
  LockKeyhole,
  ScanSearch,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Rights-aware video repurposing",
  description: "Turn hour-long, authorised video into short-form clips with AI moment-finding, subtitle editing and FFmpeg exports — with licence scope, territory and expiry enforced before anything is released.",
};

const STEPS = [
  { icon: Upload, title: "Upload authorised video", text: "Resumable uploads for files up to 60 minutes. Every upload records who declared ownership, when, and where the footage came from." },
  { icon: ScrollText, title: "Register the rights", text: "Ownership or licence terms: holder, territories, permitted uses, derivative rights, expiry, evidence. Processing stays locked until a rights record exists." },
  { icon: AudioLines, title: "Process the full recording", text: "Speech-to-text across the whole hour, scene detection and topic analysis run in the background and survive restarts." },
  { icon: Sparkles, title: "Review AI-ranked moments", text: "Clip candidates are ranked by a language model for topic coherence, hook strength and takeaway value — each with a plain-English reason." },
  { icon: Crop, title: "Edit, caption and reframe", text: "Trim on a timeline, edit subtitles line by line, and reframe to vertical, square or landscape with a live preview." },
  { icon: ShieldCheck, title: "Approve and release", text: "Rights are re-checked at render, approval and every download. A rights manager approves. Revoke a licence and access closes everywhere." },
];

const FEATURES = [
  { icon: ShieldCheck, title: "Rights enforced, not just recorded", text: "Scope, territory, expiry, permitted use, derivative rights and clip-length caps are checked by the server on export, approval, download and distribution. Revocation suspends assets and invalidates exports in one transaction." },
  { icon: Gauge, title: "Built for long-form", text: "Chunked, resumable uploads with per-chunk integrity checks. Transcription is checkpointed every ten minutes, so an interrupted hour-long job resumes instead of restarting." },
  { icon: ScanSearch, title: "Moment-finding that explains itself", text: "A local sentence-embedding model finds topic boundaries and scores candidate clips. Suggestions are spread across the recording and each one says why it was chosen." },
  { icon: Captions, title: "Subtitles you can actually edit", text: "Word-timed captions generated for each clip, editable per line (text, timing, split, merge) without touching the source transcript. Burned into the export or downloaded as SRT." },
  { icon: Layers, title: "Real MP4 exports", text: "FFmpeg renders vertical 9:16, 4:5, square and landscape files with title cards and burned-in captions. Progress is the real encoder position, not an animation." },
  { icon: LockKeyhole, title: "Private by design", text: "Your footage is processed on your own infrastructure with open-source tools. Files stay private, downloads are permission- and rights-checked, and every sensitive action is in the audit log." },
  { icon: Users, title: "Roles and approvals", text: "Viewer, editor, rights manager, admin and owner. Optional separation of duties so the person who requests an export can't be the one who approves it." },
  { icon: ClipboardCheck, title: "A history you can show a client", text: "Persistent project history across uploads, processing, edits, exports and approvals, plus delivery records and a downloadable rights certificate with every package." },
];

const SEGMENTS = [
  ["Media agencies", "Cut client footage into social clips without losing track of what each client's licence allows."],
  ["Podcast networks", "Turn full episodes into ranked highlight clips with accurate captions in minutes."],
  ["Film distributors", "Repurpose trailers and archive material inside territory, window and clip-length restrictions."],
  ["Educational publishers", "Pull teaching moments from long lectures while keeping educational-use boundaries explicit."],
];

const FAQ = [
  ["Does my footage go to an AI service?", "No. Transcription (Whisper), scene detection, topic analysis and rendering all run on the machines you deploy to. An optional external transcription provider exists but is off by default and requires both server credentials and explicit workspace consent."],
  ["How long can a video be?", "Up to 60 minutes by default, with the file-size and duration limits configurable independently per deployment (and lower per workspace)."],
  ["Can it post to TikTok, Instagram or YouTube for me?", "Not today. Those platforms require app approval and per-account authorisation. CLIPFORGE delivers approved MP4s as downloads, ZIP packages with a rights certificate, or signed webhooks to your own tooling. Nothing is ever published automatically."],
  ["What does 'rights-aware' mean in practice?", "Before a clip can be rendered, approved, downloaded or distributed, the server checks it against the licence on the source: is it active and unexpired, does it permit this use in this territory, does it grant derivative rights, is the clip short enough. If a licence is later revoked or expires, dependent exports stop working."],
  ["What languages are supported?", "Transcription uses Whisper, which is multilingual. The default clip-ranking model is English; a multilingual embedding model can be configured for other languages."],
  ["How is it deployed?", "A web app, an API and one or more background workers, backed by PostgreSQL and S3-compatible object storage (or local disk on a single server). Everything runs on CPU; no GPU is required."],
];

export default function Landing() {
  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_50%_-10%,color-mix(in_srgb,var(--accent)_22%,transparent),transparent_70%)]" />
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16 md:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface-2/60 px-3 py-1 text-xs text-muted">
              <ShieldCheck className="size-3.5 text-accent-strong" /> Built for teams who need to prove they had the right to publish
            </p>
            <h1 className="text-balance text-4xl font-semibold leading-[1.1] tracking-tight md:text-6xl">
              Turn hour-long video into short-form clips <span className="text-accent-strong">with the rights to back it up</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-pretty text-[17px] leading-relaxed text-muted">
              Upload authorised footage, let CLIPFORGE transcribe the whole recording and surface the best moments, edit subtitles and framing, and export finished MP4s — while licence scope, territory and expiry are enforced before anything is released.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/register">
                  Create a workspace <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/contact">Request a pilot</Link>
              </Button>
            </div>
          </div>

          {/* the real pipeline, as a diagram — every label is something the product does */}
          <div className="mx-auto mt-16 max-w-5xl rounded-2xl border border-border bg-surface/70 p-3 shadow-pop md:p-5" aria-label="CLIPFORGE workflow">
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              {[
                [FileVideo, "Upload", "Resumable, ≤ 60 min"],
                [ScrollText, "Rights", "Licence & territory"],
                [AudioLines, "Transcribe", "Whisper, checkpointed"],
                [Sparkles, "Moments", "Semantic ranking"],
                [Crop, "Edit", "Trim · captions · reframe"],
                [ShieldCheck, "Approve", "Re-checked at every gate"],
              ].map(([Icon, t, s], i) => {
                const I = Icon as typeof FileVideo;
                return (
                  <li key={t as string} className="relative rounded-xl border border-border bg-surface-2/60 p-4">
                    <span className="tabular absolute right-3 top-3 text-[11px] text-subtle">{i + 1}</span>
                    <I className="mb-3 size-5 text-accent-strong" />
                    <div className="text-[14px] font-medium">{t as string}</div>
                    <div className="mt-0.5 text-xs text-muted">{s as string}</div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section id="how-it-works" className="scroll-mt-20 border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <SectionHead eyebrow="How it works" title="From long recording to approved clip, with a paper trail" />
          <ol className="mt-12 grid gap-x-10 gap-y-9 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-accent-strong">
                  <Icon className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">
                    <span className="tabular mr-1.5 text-subtle">{i + 1}.</span>
                    {title}
                  </h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* features */}
      <section id="features" className="scroll-mt-20 border-b border-border bg-surface/30">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <SectionHead eyebrow="Features" title="Everything a rights-conscious editing team needs, nothing it doesn't" />
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-2xl border border-border bg-surface p-6 shadow-lift">
                <Icon className="mb-4 size-5 text-accent-strong" />
                <h3 className="text-[16px] font-semibold tracking-tight">{title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* who */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <SectionHead eyebrow="Who it's for" title="Teams that repurpose content they don't always own outright" />
          <dl className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {SEGMENTS.map(([t, d]) => (
              <div key={t} className="bg-surface p-6">
                <dt className="text-[15px] font-semibold">{t}</dt>
                <dd className="mt-2 text-[13.5px] leading-relaxed text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* pilot */}
      <section id="pilot" className="scroll-mt-20 border-b border-border bg-surface/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <SectionHead eyebrow="Pilot programme" title="We're onboarding a small number of teams" align="left" />
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted">
              CLIPFORGE is available to pilot customers now. We'll help you load your real licences, deploy it where your footage lives, and measure hours saved and rights incidents caught. There's no self-serve billing yet — pricing is agreed with each pilot team.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/contact">Talk to us</Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/security">Read the security overview</Link>
              </Button>
            </div>
          </div>
          <ul className="space-y-3 rounded-2xl border border-border bg-surface p-6 text-[14px]">
            {[
              "Deploy on your infrastructure or a managed environment",
              "Up to 60-minute videos; limits tuned to your needs",
              "Your licences, territories and approval rules configured with you",
              "Direct line to the engineers building it",
            ].map((x) => (
              <li key={x} className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* faq */}
      <section id="faq" className="scroll-mt-20 border-b border-border">
        <div className="mx-auto max-w-3xl px-5 py-20">
          <SectionHead eyebrow="FAQ" title="Straight answers" />
          <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-surface">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">
                  {q}
                  <span className="text-muted transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 text-[14px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* cta */}
      <section>
        <div className="mx-auto max-w-4xl px-5 py-20 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight md:text-4xl">Ship the clips. Keep the paper trail.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[15px] text-muted">Create a workspace and process your first recording, or tell us about your catalogue and we'll set up a pilot.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild variant="primary" size="lg">
              <Link href="/register">Create a workspace</Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <Link href="/contact">Request a pilot</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

function SectionHead({ eyebrow, title, align = "center" }: { eyebrow: string; title: string; align?: "center" | "left" }) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl"}>
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-strong">{eyebrow}</p>
      <h2 className="mt-3 text-balance text-3xl font-semibold leading-tight tracking-tight md:text-[34px]">{title}</h2>
    </div>
  );
}
