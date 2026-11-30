import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ParticleField } from "@/components/fx/particle-field";

const POINTS = [
  { title: "Whole recordings, not snippets", text: "Hour-long uploads resume after a dropped connection, and processing picks up from its last checkpoint." },
  { title: "Local, CPU-friendly processing", text: "FFmpeg, PySceneDetect and optional local Whisper run on your machine. No footage leaves it." },
  { title: "You decide what ships", text: "Accept or reject every suggested moment, edit the captions, then render. Nothing is posted for you." },
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen">
      <ParticleField variant="stream" />
      <div className="relative z-10 grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        <aside className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background/80 via-background/30 to-transparent" />
          <div className="relative flex items-center gap-2.5">
            <Logo size={32} />
            <span className="display-md text-[22px] tracking-[0.02em]">CLIPFORGE</span>
          </div>
          <div className="relative max-w-md space-y-9">
            <h2 className="display text-[clamp(2.6rem,4.4vw,4rem)]">
              Turn <span className="whitespace-nowrap">long-form</span> video into <span className="whitespace-nowrap">short-form,</span> <span className="text-foreground/50">without scrubbing through it.</span>
            </h2>
            <ol className="space-y-5">
              {POINTS.map(({ title, text }, i) => (
                <li key={title} className="grid grid-cols-[2rem_1fr] gap-x-2">
                  <span className="timecode pt-0.5 text-[12px] text-accent-strong">0{i + 1}</span>
                  <span>
                    <span className="block text-[14px] font-medium">{title}</span>
                    <span className="block text-[13px] leading-relaxed text-muted">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <p className="relative text-xs text-subtle">Built for media agencies, podcast networks, publishers and solo creators.</p>
        </aside>
        <main className="flex items-center justify-center border-l border-border/60 bg-background/88 p-6 backdrop-blur-sm">
          <div className="w-full max-w-sm">
            <div className="mb-8 space-y-1.5">
              <h1 className="display-md text-[34px]">{title}</h1>
              <p className="text-[13.5px] text-muted">{subtitle}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
