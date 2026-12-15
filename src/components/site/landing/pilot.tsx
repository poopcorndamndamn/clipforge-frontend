import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FACTS, SEGMENTS } from "./content";

const FACT_PLATE = {
  ink: "ink bg-[var(--plate-ink)] text-[#f2f1ed]",
  paper: "bg-surface text-foreground border border-border",
  red: "bg-[var(--plate-red)] text-[#0b0b0b]",
  cobalt: "bg-[var(--plate-cobalt)] text-[#f2f1ed]",
} as const;

/** Three zeros that are true today and why they can be, then the offer for teams. */
export function Pilot() {
  return (
    <section id="pilot" data-header="paper" className="paper relative">
      <div className="mx-auto max-w-[1400px] px-5 py-28 md:px-8 md:py-40">
        <div className="text-center">
          <h2 className="display mx-auto max-w-[12ch] text-[clamp(2.6rem,6vw,5.8rem)]">Nothing uploaded. Nothing charged.</h2>
          <p className="mx-auto mt-6 max-w-[52ch] text-pretty text-[16.5px] leading-relaxed text-muted">
            Cloud rendering costs money by the minute, and somebody has to pay for it. Hilitr uses the computer you already own, so there is nothing to meter and nothing to bill.
          </p>
        </div>

        <ul className="mx-auto mt-16 grid max-w-5xl gap-4 md:grid-cols-3">
          {FACTS.map((f) => (
            <li key={f.unit} className={cn("relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-[22px] p-6 md:aspect-[3/4]", FACT_PLATE[f.plate])}>
              <span className="label opacity-80">{f.unit}</span>
              <span className="display text-[clamp(6rem,13vw,11rem)] leading-[0.8]">{f.value}</span>
              <span className="max-w-[22ch] text-[14.5px] leading-snug">{f.label}</span>
            </li>
          ))}
        </ul>

        <div className="mx-auto mt-20 grid max-w-5xl gap-12 border-t border-border pt-12 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div>
            <p className="max-w-xl text-[17px] leading-relaxed">
              Clipping as a team? We&apos;re onboarding a small number of teams now. We help you set Hilitr up where your footage lives and measure the hours it saves.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="primary" size="lg">
                <Link href="/contact">Talk to us</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/security">Read the security overview</Link>
              </Button>
            </div>
          </div>
          <div>
            <p className="label text-subtle">Built for</p>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {SEGMENTS.map((s) => (
                <li key={s} className="flex items-center justify-between py-3.5 text-[15px]">
                  {s}
                  <span aria-hidden className="size-1.5 rounded-full bg-accent" />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
