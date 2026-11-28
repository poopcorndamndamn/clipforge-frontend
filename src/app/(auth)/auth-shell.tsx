import { Clapperboard, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/logo";

const POINTS = [
  { icon: ShieldCheck, title: "Rights checked at every step", text: "Licence scope, territory and expiry are enforced before export, approval, download and distribution." },
  { icon: Clapperboard, title: "Local, CPU-friendly processing", text: "FFmpeg, PySceneDetect and optional local Whisper run on your machine. No footage leaves it." },
  { icon: Sparkles, title: "Review before anything ships", text: "Nothing is published without an explicit, rights-approved human decision." },
];

// A decorative, illustrative transcript reel. Lines marked as moments light up in electric blue.
const TRANSCRIPT: [string, string, boolean][] = [
  ["00:03:12", "Let's start with where the footage actually came from.", false],
  ["00:04:04", "So why does nobody check the licence before the edit?", true],
  ["00:06:02", "Most teams find out about a territory problem after publishing.", false],
  ["00:11:47", "The contract said social only, and only in two markets.", false],
  ["00:17:28", "Clear the rights first, then cut as many clips as you like.", true],
  ["00:22:15", "Captions matter more than the thumbnail, honestly.", false],
  ["00:30:51", "Here is what changed when we went vertical-first.", true],
  ["00:38:09", "Approvals used to live in somebody's inbox.", false],
  ["00:44:14", "Every clip should carry its own paper trail.", true],
  ["00:52:40", "If the licence is revoked, the clip has to come down too.", false],
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)]">
      <aside className="relative isolate hidden flex-col justify-between overflow-hidden border-r border-border bg-surface p-12 lg:flex">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_60%_at_15%_30%,rgb(46_91_255/0.3),transparent_70%),radial-gradient(45%_55%_at_95%_85%,rgb(200_16_46/0.26),transparent_70%)]" />
        <Link href="/" className="pressable self-start" aria-label="CLIPFORGE home">
          <Wordmark size={32} />
        </Link>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] items-center gap-10">
          <div className="space-y-8">
            <h2>
              <span className="font-poster block whitespace-nowrap text-[clamp(40px,4.2vw,68px)]">Long-form in.</span>
              <span className="font-serif-i mt-2 block text-[clamp(36px,3.6vw,58px)] leading-none text-blood">Cleared clips out.</span>
            </h2>
            <ul className="space-y-5">
              {POINTS.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="flex animate-[cf-enter_500ms_var(--ease-out)_both] gap-3.5" style={{ animationDelay: `${200 + i * 90}ms` }}>
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-border-strong bg-background/70 text-accent">
                    <Icon className="size-4" />
                  </span>
                  <span>
                    <span className="block text-[14px] font-medium">{title}</span>
                    <span className="block text-[13px] leading-relaxed text-muted">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div aria-hidden className="relative h-[420px] overflow-hidden rounded-3xl border border-border-strong bg-background/80 [mask-image:linear-gradient(transparent,black_18%,black_82%,transparent)]">
            <div className="animate-[cf-reel_38s_linear_infinite] space-y-1 p-3">
              {[...TRANSCRIPT, ...TRANSCRIPT].map(([tc, line, moment], i) => (
                <div key={i} className={moment ? "rounded-lg border border-accent/40 bg-accent/[0.08] p-3" : "p-3"}>
                  <div className={moment ? "font-mono text-[10px] text-accent" : "font-mono text-[10px] text-subtle"}>
                    {tc}
                    {moment && " · MOMENT"}
                  </div>
                  <div className={moment ? "mt-1 text-[13px] leading-snug text-foreground" : "mt-1 text-[13px] leading-snug text-muted"}>{line}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">For media agencies · podcast networks · distributors · educational publishers</p>
      </aside>

      <main className="relative flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm animate-[cf-enter_420ms_var(--ease-out)_both]">
          <Link href="/" className="mb-10 inline-flex lg:hidden" aria-label="CLIPFORGE home">
            <Wordmark />
          </Link>
          <div className="mb-8 space-y-2">
            <h1 className="text-[34px] font-medium leading-[1.02] tracking-[-0.04em]">{title}</h1>
            <p className="text-[14px] text-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
