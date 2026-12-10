import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ClipCard } from "@/components/site/landing/clip-card";
import { CtaBand } from "@/components/site/product/kit";
import { Line, RiseLines } from "@/components/site/product/reveal";
import { USE_CASE_DATA } from "@/components/site/product/use-cases";

export const metadata: Metadata = { title: "Use cases", description: "How podcasts, agencies, educators and creators use CLIPFORGE to turn long recordings into short clips." };

export default function UseCasesIndex() {
  return (
    <>
      <section data-header="dark" className="relative">
        <div className="mx-auto max-w-[1400px] px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20">
          <p className="label flex items-center gap-2 text-subtle">
            <span className="rec-dot" /> Use cases
          </p>
          <RiseLines as="h1" className="display mt-5 text-[clamp(2.9rem,7vw,7rem)]">
            <Line>One recording,</Line>
            <Line>four ways to cut it.</Line>
          </RiseLines>
          <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {USE_CASE_DATA.map((u) => (
              <li key={u.slug}>
                <Link href={`/use-cases/${u.slug}`} className="group block rounded-[22px] border border-border bg-surface p-4 transition-colors hover:border-foreground">
                  <div className="grid grid-cols-3 gap-2">
                    {u.clips.map((c) => (
                      <ClipCard key={c.caption} clip={c} compact />
                    ))}
                  </div>
                  <span className="mt-5 flex items-end justify-between gap-3 px-1 pb-1">
                    <span>
                      <span className="display-md block text-[1.9rem]">{u.label}</span>
                      <span className="mt-1 block text-[13.5px] text-muted">{u.title.join(" ")}</span>
                    </span>
                    <ArrowUpRight className="mb-1 size-5 shrink-0 text-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </span>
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
