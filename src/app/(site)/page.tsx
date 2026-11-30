import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EXPORT_X } from "@/components/fx/constants";
import { Reveal } from "@/components/fx/reveal";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Turn long video into short clips",
  description: "Upload an hour-long recording and CLIPFORGE transcribes it, finds the best moments, lets you edit captions and framing, and exports finished MP4s.",
};

// The pipeline, in the order the product runs it. Every label is something CLIPFORGE actually does.
const STEPS = [
  { title: "Upload the recording", short: "Upload", note: "Resumable, ≤ 60 min", text: "Resumable uploads for files up to 60 minutes. Close the tab mid-upload and pick up where you stopped." },
  { title: "Process the full recording", short: "Transcribe", note: "Whisper, checkpointed", text: "Speech-to-text across the whole hour, scene detection and topic analysis run in the background and survive restarts." },
  { title: "Review AI-ranked moments", short: "Moments", note: "Semantic ranking", text: "Clip candidates are ranked by a language model for topic coherence, hook strength and takeaway value, each with a plain-English reason." },
  { title: "Edit, caption and reframe", short: "Edit", note: "Trim · captions · reframe", text: "Trim on a timeline, edit subtitles line by line, and reframe to vertical, square or landscape with a live preview." },
  { title: "Export and download", short: "Export", note: "Real FFmpeg MP4", text: "Pick a preset and render. The progress bar is the real encoder position, and the finished MP4 downloads the moment it is ready." },
];

// The four shapes every clip can be exported in (from the export presets).
const FORMATS = [
  { ratio: "9:16", name: "Vertical", text: "Shorts, Reels and TikTok-style feeds, at 1080×1920 or a faster 720×1280.", w: 9, h: 16 },
  { ratio: "4:5", name: "Portrait", text: "Feed posts at 1080×1350.", w: 4, h: 5 },
  { ratio: "1:1", name: "Square", text: "Works everywhere a feed does.", w: 1, h: 1 },
  { ratio: "16:9", name: "Landscape", text: "Keep the original frame for YouTube and web embeds.", w: 16, h: 9 },
];

const FEATURES = [
  { title: "Built for long-form", text: "Chunked, resumable uploads with per-chunk integrity checks. Transcription is checkpointed every ten minutes, so an interrupted hour-long job resumes instead of restarting." },
  { title: "Moment-finding that explains itself", text: "A local sentence-embedding model finds topic boundaries and scores candidate clips. Suggestions are spread across the recording and each one says why it was chosen." },
  { title: "Subtitles you can actually edit", text: "Word-timed captions generated for each clip, editable per line (text, timing, split, merge) without touching the source transcript. Burned into the export or downloaded as SRT." },
  { title: "Real MP4 exports", text: "FFmpeg renders vertical 9:16, 4:5, square and landscape files with title cards and burned-in captions. Progress is the real encoder position, not an animation." },
  { title: "Private by design", text: "Your footage is processed on your own infrastructure with open-source tools. Files stay private to your account, and sensitive actions are written to an audit log." },
  { title: "Just projects and work", text: "Create an account, make a project, upload a video. No workspaces to set up, no roles to assign, no approval queue between you and the download." },
];

const SEGMENTS = [
  ["Media agencies", "Cut client footage into social clips without a day in the timeline."],
  ["Podcast networks", "Turn full episodes into ranked highlight clips with accurate captions in minutes."],
  ["Educators and publishers", "Pull the teaching moments out of long lectures and webinars."],
  ["Solo creators", "Repurpose your own streams and interviews into a week of short-form posts."],
];

const FAQ = [
  ["Does my footage go to an AI service?", "No. Transcription (Whisper), scene detection, topic analysis and rendering all run on the machines you deploy to. An optional external transcription provider exists but is off by default and requires both server credentials and your explicit consent in account settings."],
  ["How long can a video be?", "Up to 60 minutes by default, with the file-size and duration limits configurable independently per deployment."],
  ["Can it post to TikTok, Instagram or YouTube for me?", "Not today. Those platforms require app approval and per-account authorisation. CLIPFORGE gives you finished MP4s (and SRT captions) to download and post yourself. Nothing is ever published automatically."],
  ["Can I change the clips the AI picks?", "Yes. Accept or reject any suggestion, trim it on the timeline, edit every caption line, or cut a clip of your own from the player with in and out points."],
  ["What languages are supported?", "Transcription uses Whisper, which is multilingual. The default clip-ranking model is English; a multilingual embedding model can be configured for other languages."],
  ["How is it deployed?", "A web app, an API and one or more background workers, backed by PostgreSQL and S3-compatible object storage (or local disk on a single server). Everything runs on CPU; no GPU is required."],
];

export default function Landing() {
  return (
    <>
      {/* hero: the particle stream behind it is the product, raw footage flowing toward finished exports */}
      <section className="relative flex min-h-[calc(100svh-4rem)] flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-r from-background/70 via-background/25 to-transparent md:w-[62%]" />
        <div aria-hidden className="timecode pointer-events-none absolute top-24 hidden text-[10px] uppercase text-accent-strong [writing-mode:vertical-rl] md:block" style={{ left: `calc(${EXPORT_X * 100}% + 10px)` }}>
          Exports
        </div>

        <div className="relative mx-auto w-full max-w-6xl flex-1 px-5 pt-14 md:pt-20">
          <h1 className="display max-w-[17ch] text-[clamp(2.7rem,7.2vw,6.2rem)]">
            Turn <span className="whitespace-nowrap">hour-long</span> video into <span className="whitespace-nowrap">short-form</span> clips <span className="text-foreground/50">without scrubbing through it</span>
          </h1>
          <p className="mt-7 max-w-xl text-pretty text-[17px] leading-relaxed text-muted">
            Upload a recording, let CLIPFORGE transcribe the whole thing and surface the best moments, edit subtitles and framing, and download finished MP4s.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild variant="primary" size="lg">
              <Link href="/register">
                Create an account <ArrowRight />
              </Link>
            </Button>
            <Link href="/contact" className="group inline-flex items-center gap-2 text-[15px] text-foreground underline decoration-border-strong underline-offset-[6px] transition-colors hover:decoration-accent">
              Request a pilot
            </Link>
          </div>
        </div>

        {/* the real pipeline, laid out as a ruler */}
        <div className="relative mx-auto w-full max-w-6xl px-5 pb-8 pt-16" aria-label="CLIPFORGE workflow">
          <div className="relative">
            <div aria-hidden className="ticks h-2 border-t border-border-strong" />
            <span aria-hidden className="absolute -top-px h-4 w-px bg-accent shadow-[0_0_10px_2px_rgb(255_91_46/0.55)] [animation:playhead_10s_linear_infinite]" />
          </div>
          <ol className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s.short}>
                <span className="timecode text-[11px] text-accent-strong">0{i + 1}</span>
                <div className="mt-0.5 text-[14px] font-medium">{s.short}</div>
                <div className="text-xs text-muted">{s.note}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* how it works */}
      <section id="how-it-works" className="relative scroll-mt-16 border-t border-border/60">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-28 lg:grid-cols-[5fr_7fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Reveal>
              <h2 className="display-md text-[clamp(2.2rem,4.6vw,3.6rem)]">From long recording to finished clip, in five steps</h2>
            </Reveal>
          </div>
          <ol className="border-t border-border/60">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title} className="grid grid-cols-[3.25rem_1fr] gap-x-4 border-b border-border/60 py-8">
                <span className="timecode pt-1 text-[13px] text-accent-strong">0{i + 1}</span>
                <div>
                  <h3 className="display-md text-[26px]">{s.title}</h3>
                  <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-muted">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* formats */}
      <section id="formats" className="relative scroll-mt-16 border-t border-border/60">
        <div className="mx-auto max-w-6xl px-5 py-28">
          <Reveal>
            <h2 className="display text-[clamp(2.6rem,6.2vw,5.2rem)]">One recording. Four shapes.</h2>
            <p className="mt-6 max-w-2xl text-[16px] leading-relaxed text-muted">
              Every clip can be rendered for any feed. Pick the frame, preview the crop and captions live, then export.
            </p>
          </Reveal>
          <ol className="mt-14 grid border-y border-border/60 md:grid-cols-4">
            {FORMATS.map((f, i) => (
              <Reveal as="li" key={f.ratio} delay={i * 70} className="border-b border-border/60 py-6 last:border-b-0 md:border-b-0 md:border-r md:px-5 md:first:pl-0 md:last:border-r-0 md:last:pr-0">
                <div aria-hidden className="flex h-24 items-end">
                  <span className="block border border-accent/70 bg-accent/10" style={{ height: `${Math.min(96, (96 * f.h) / Math.max(f.w, f.h))}px`, width: `${Math.min(96, (96 * f.w) / Math.max(f.w, f.h))}px` }} />
                </div>
                <span className="timecode mt-4 block text-[11px] text-accent-strong">{f.ratio}</span>
                <h3 className="display-md mt-1 text-[22px]">{f.name}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{f.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* features */}
      <section id="features" className="relative scroll-mt-16 border-t border-border/60 bg-background/60">
        <div className="mx-auto max-w-6xl px-5 py-28">
          <Reveal>
            <h2 className="display-md max-w-3xl text-[clamp(2.2rem,4.6vw,3.6rem)]">Everything an editing team needs to clip a long recording, nothing it doesn&apos;t</h2>
          </Reveal>
          <div className="mt-14 grid gap-x-16 md:grid-cols-2">
            {FEATURES.map(({ title, text }) => (
              <Reveal as="article" key={title} className="border-t border-border/60 py-7">
                <h3 className="display-md text-[23px]">{title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* who */}
      <section className="relative border-t border-border/60">
        <div className="mx-auto max-w-6xl px-5 py-28">
          <Reveal>
            <h2 className="display-md max-w-3xl text-[clamp(2.2rem,4.6vw,3.6rem)]">Built for teams that cut long recordings</h2>
          </Reveal>
          <dl className="mt-14 border-b border-border/60">
            {SEGMENTS.map(([t, d]) => (
              <Reveal key={t} className="grid gap-2 border-t border-border/60 py-7 md:grid-cols-[1fr_1.4fr] md:gap-12">
                <dt className="display-md text-[clamp(1.6rem,3vw,2.3rem)]">{t}</dt>
                <dd className="max-w-lg text-[15px] leading-relaxed text-muted md:pt-1.5">{d}</dd>
              </Reveal>
            ))}
          </dl>
        </div>
      </section>

      {/* pilot */}
      <section id="pilot" className="relative scroll-mt-16 border-t border-border/60 bg-background/60">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-28 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <Reveal>
            <h2 className="display-md text-[clamp(2.2rem,4.6vw,3.6rem)]">We&apos;re onboarding a small number of teams</h2>
            <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-muted">
              CLIPFORGE is available to pilot customers now. We&apos;ll help you deploy it where your footage lives and measure the hours it saves. There&apos;s no self-serve billing yet — pricing is agreed with each pilot team.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/contact">Talk to us</Link>
              </Button>
              <Link href="/security" className="text-[15px] text-foreground underline decoration-border-strong underline-offset-[6px] transition-colors hover:decoration-accent">
                Read the security overview
              </Link>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <ul className="divide-y divide-border/60 border-y border-border/60 text-[14.5px]">
              {[
                "Deploy on your infrastructure or a managed environment",
                "Up to 60-minute videos; limits tuned to your needs",
                "Engine and model choices configured with you",
                "Direct line to the engineers building it",
              ].map((x) => (
                <li key={x} className="flex gap-4 py-4">
                  <span aria-hidden className="mt-[7px] size-1.5 shrink-0 bg-accent" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* faq */}
      <section id="faq" className="relative scroll-mt-16 border-t border-border/60">
        <div className="mx-auto max-w-3xl px-5 py-28">
          <Reveal>
            <h2 className="display-md text-[clamp(2.2rem,4.6vw,3.6rem)]">Straight answers</h2>
          </Reveal>
          <div className="mt-12 divide-y divide-border/60 border-y border-border/60">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[16px] font-medium">
                  {q}
                  <span className="timecode text-lg text-accent-strong transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </summary>
                <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* cta */}
      <section className="relative border-t border-border/60">
        <div className="mx-auto flex min-h-[78svh] max-w-6xl flex-col justify-center px-5 py-24">
          <Reveal>
            <h2 className="display max-w-[14ch] text-[clamp(3rem,9vw,7.4rem)]">Find the moments. Ship the clips.</h2>
            <p className="mt-7 max-w-xl text-[16px] leading-relaxed text-muted">Create an account and process your first recording, or tell us what you want to clip and we&apos;ll set up a pilot.</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/register">
                  Create an account <ArrowRight />
                </Link>
              </Button>
              <Link href="/contact" className="text-[15px] text-foreground underline decoration-border-strong underline-offset-[6px] transition-colors hover:decoration-accent">
                Request a pilot
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
