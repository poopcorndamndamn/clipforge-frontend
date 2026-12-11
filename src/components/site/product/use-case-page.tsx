import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ClipCard } from "../landing/clip-card";
import { CtaBand, PageHero } from "./kit";
import { CHAPTERS, USE_CASES } from "./pages";
import { FadeIn, Line, RiseLines } from "./reveal";
import type { UseCase } from "./use-cases";

/** Three clips fanned like a hand of cards. Decorative. */
function Fan({ uc }: { uc: UseCase }) {
  return (
    <div aria-hidden inert className="relative mx-auto aspect-[5/4] w-full max-w-[560px]">
      {uc.clips.map((c, i) => (
        <div
          key={c.caption}
          className="absolute top-1/2 w-[34%]"
          style={{ left: `${18 + i * 24}%`, transform: `translate(-50%, -50%) rotate(${(i - 1) * 9}deg) translateY(${i === 1 ? -6 : 4}%)`, zIndex: i === 1 ? 2 : 1 }}
        >
          <ClipCard clip={c} className="shadow-[0_40px_60px_-24px_rgb(0_0_0/0.9)]" />
        </div>
      ))}
    </div>
  );
}

export function UseCasePage({ uc }: { uc: UseCase }) {
  const others = USE_CASES.filter((u) => !u.href.endsWith(`/${uc.slug}`));
  return (
    <>
      <PageHero label={`For ${uc.label.toLowerCase()}`} title={uc.title} intro={uc.intro} visual={<Fan uc={uc} />} />

      <section data-header="paper" className="paper relative">
        <div className="mx-auto max-w-[1400px] px-5 py-24 md:px-8 md:py-32">
          <RiseLines as="h2" className="display text-[clamp(2.4rem,5.2vw,5rem)]">
            <Line>How it fits</Line>
          </RiseLines>
          <ol className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {uc.steps.map((s, i) => {
              const ch = CHAPTERS.find((c) => c.href === s.href);
              return (
                <li key={s.title}>
                  <FadeIn delay={i * 0.06} className="h-full">
                    <Link href={s.href} className="group flex h-full flex-col rounded-[22px] border border-border bg-surface p-6 transition-colors hover:border-foreground">
                      <span className="flex items-center justify-between">
                        <span className="timecode text-[12px] text-subtle">0{i + 1}</span>
                        <ArrowUpRight className="size-5 text-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                      </span>
                      <span className="display-md mt-10 text-[1.7rem]">{s.title}</span>
                      <span className="mt-3 text-[14.5px] leading-relaxed text-muted">{s.text}</span>
                      {ch && <span className="label mt-auto pt-6 text-accent-strong">{ch.label}</span>}
                    </Link>
                  </FadeIn>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section data-header="dark" className="relative">
        <div className="mx-auto grid max-w-[1400px] gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
          <div>
            <p className="label text-subtle">Where to start</p>
            <h2 className="display-md mt-4 text-[clamp(1.9rem,3.4vw,3.2rem)]">Settings worth trying first</h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-muted">Every one of these is a real option in the app. Change any of them per clip.</p>
          </div>
          <div>
            <table className="w-full border-t border-border text-left">
              <thead>
                <tr className="label text-subtle">
                  <th scope="col" className="py-3 pr-4 font-medium">Setting</th>
                  <th scope="col" className="py-3 pr-4 font-medium">Try</th>
                  <th scope="col" className="hidden py-3 font-medium sm:table-cell">Why</th>
                </tr>
              </thead>
              <tbody>
                {uc.settings.map(([k, v, why]) => (
                  <tr key={k} className="border-t border-border">
                    <th scope="row" className="py-4 pr-4 text-[14.5px] font-medium">{k}</th>
                    <td className="py-4 pr-4 text-[14.5px]">
                      {v}
                      <span className="mt-1 block text-[13px] text-muted sm:hidden">{why}</span>
                    </td>
                    <td className="hidden py-4 text-[14px] text-muted sm:table-cell">{why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section data-header="dark" className="relative border-t border-border/70">
        <div className="mx-auto max-w-[1400px] px-5 py-16 md:px-8">
          <p className="label text-subtle">Also built for</p>
          <ul className="mt-6 grid gap-x-10 md:grid-cols-3">
            {others.map((o) => (
              <li key={o.href} className="border-t border-border">
                <Link href={o.href} className="group flex items-end justify-between gap-4 py-6">
                  <span>
                    <span className="display-md block text-[clamp(1.8rem,3vw,2.6rem)] transition-colors group-hover:text-accent">{o.label}</span>
                    <span className="mt-1 block text-[14px] text-muted">{o.blurb}</span>
                  </span>
                  <ArrowUpRight className="mb-2 size-6 shrink-0 text-muted transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
