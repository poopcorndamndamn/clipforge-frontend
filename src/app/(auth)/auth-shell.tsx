import { Clapperboard, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

const POINTS = [
  { icon: ShieldCheck, title: "Rights checked at every step", text: "Licence scope, territory and expiry are enforced before export, approval, download and distribution." },
  { icon: Clapperboard, title: "Local, CPU-friendly processing", text: "FFmpeg, PySceneDetect and optional local Whisper run on your machine. No footage leaves it." },
  { icon: Sparkles, title: "Review before anything ships", text: "Nothing is published without an explicit, rights-approved human decision." },
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <aside className="glow relative hidden flex-col justify-between overflow-hidden border-r border-border p-12 lg:flex">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
            <rect width="32" height="32" rx="9" fill="#171a24" stroke="#353b4d" />
            <path d="M9 21.5V10.5l7 4.2 7-4.2v11" fill="none" stroke="#8b7cff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="16" cy="21.5" r="2" fill="#4c8dff" />
          </svg>
          <span className="text-lg font-semibold tracking-tight">CLIPFORGE</span>
        </div>
        <div className="max-w-md space-y-8">
          <h2 className="text-[34px] font-semibold leading-[1.15] tracking-tight">
            Turn long-form video into short-form,
            <span className="text-accent-strong"> with the rights to back it up.</span>
          </h2>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-accent-strong">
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
        <p className="text-xs text-subtle">Built for media agencies, podcast networks, distributors and educational publishers.</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-[13.5px] text-muted">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
