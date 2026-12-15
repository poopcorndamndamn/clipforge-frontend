"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { blockingReason, detectCaps, type DeviceCaps } from "@/lib/local/capabilities";
import { gsap, prefersReducedMotion, useIsoLayoutEffect } from "./motion";

// What runs where, as the code does it (lib/local/*, public/local/*.worker.js). Keep this in step with the app:
// Whisper shares its blocks between WebGPU and CPU workers; faces and lips run on the CPU; frames are composited on a
// GPU-backed canvas and encoded with WebCodecs, which uses the graphics card's video engine when there is one.
const JOBS: { job: string; how: string; chips: ("GPU" | "CPU" | "Disk")[] }[] = [
  { job: "Open the video", how: "Read straight from your disk", chips: ["Disk"] },
  { job: "Transcribe every word", how: "Whisper, shared between both chips", chips: ["GPU", "CPU"] },
  { job: "Find who is speaking", how: "Faces and lips, matched to the voice", chips: ["CPU"] },
  { job: "Crop and caption", how: "Every frame, drawn on your machine", chips: ["GPU"] },
  { job: "Render the MP4", how: "Saved to your downloads", chips: ["GPU"] },
];
const SENT = ["The transcript, as text", "Timings, cuts and clip settings", "Where faces and movement are, as numbers"];
const NEVER = ["Your video", "Its audio"];

/** The visitor's own hardware, read with the same check the app runs before it starts. Nothing is sent anywhere. */
function MachineCheck() {
  const root = useRef<HTMLDivElement>(null);
  const [caps, setCaps] = useState<DeviceCaps | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let alive = true;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        void detectCaps().then((c) => alive && setCaps(c));
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, []);

  const blocked = caps ? blockingReason(caps) : null;
  const rows: [string, string][] = caps
    ? [
        ["GPU", caps.gpuName ?? (caps.webGpu ? "Ready" : "Not available here, the CPU steps in")],
        ["CPU", `${caps.cores} thread${caps.cores === 1 ? "" : "s"}`],
        ["Video encoder", caps.h264Encode === "hardware" ? "On the graphics card" : caps.h264Encode === "software" ? "On the CPU" : "Not available here"],
      ]
    : [
        ["GPU", "Used when you have one"],
        ["CPU", "Any recent one"],
        ["Browser", "Chrome or Edge, up to date"],
      ];
  return (
    <div ref={root} className="rounded-[18px] border border-border bg-background p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-[15px] font-medium" aria-live="polite">
          {!caps ? "What it needs" : blocked ? "This browser can't run it yet" : "This device can run it"}
        </p>
        <p className="text-[12.5px] text-subtle">{caps ? "Checked in your browser just now. Nothing was sent." : "Any computer that plays video well"}</p>
      </div>
      <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="label text-subtle">{k}</dt>
            <dd className="mt-1 break-words text-[15px] font-medium capitalize-first">{v}</dd>
          </div>
        ))}
      </dl>
      {blocked && <p className="mt-4 text-[13.5px] leading-relaxed text-muted">{blocked}</p>}
    </div>
  );
}

/** The claim and its proof: five heavy jobs on the visitor's machine, a little text to the server, the video to nobody. */
export function OnDevice() {
  const root = useRef<HTMLElement>(null);
  useIsoLayoutEffect(() => {
    if (prefersReducedMotion() || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo("[data-own] > span > span", { yPercent: 125 }, { yPercent: 0, duration: 1, stagger: 0.08, ease: "expo.out", scrollTrigger: { trigger: "[data-own]", start: "top 85%" } });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="on-device" data-header="dark" className="relative border-t border-border/60">
      <div className="mx-auto max-w-[1400px] px-5 py-28 md:px-8 md:py-40">
        <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-end">
          <h2 data-own aria-label="Your GPU. Your CPU. Your video stays put." className="display text-[clamp(2.7rem,6.6vw,6.6rem)]">
            {["Your GPU.", "Your CPU.", "Your video stays put."].map((l, i) => (
              <span key={l} aria-hidden className="block overflow-hidden pb-[0.2em] -mb-[0.15em]">
                <span className={i === 2 ? "block text-muted" : "block"}>{l}</span>
              </span>
            ))}
          </h2>
          <p className="max-w-sm text-[16px] leading-relaxed text-muted md:justify-self-end">
            Cloud clipping tools upload your recording and meter your minutes. Hilitr does the heavy work on the computer in front of you, so there is nothing to charge for.
          </p>
        </div>

        <div className="mt-16 grid gap-3 md:mt-20 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <div className="rounded-[26px] border border-border-strong bg-surface p-3">
            <h3 className="display-md px-3 pb-5 pt-4 text-[clamp(1.6rem,2.6vw,2.3rem)] md:px-4">On your computer</h3>
            <MachineCheck />
            <ul className="mt-2">
              {JOBS.map((j) => (
                <li key={j.job} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-b border-border px-3 py-4 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_6rem] md:px-4">
                  <span className="text-[16px] font-medium tracking-[-0.01em]">{j.job}</span>
                  <span className="col-span-2 row-start-2 text-[14px] text-muted md:col-span-1 md:row-start-auto">{j.how}</span>
                  <span className="flex justify-end gap-1.5">
                    {j.chips.map((c) => (
                      <span key={c} className={c === "Disk" ? "timecode rounded-md border border-border-strong px-2 py-1 text-[12px] text-muted" : "timecode rounded-md bg-accent px-2 py-1 text-[12px] font-semibold text-on-accent"}>
                        {c}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col rounded-[26px] border border-dashed border-border-strong p-6 md:p-7">
            <h3 className="display-md text-[clamp(1.6rem,2.6vw,2.3rem)]">On our server</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-muted">One light job: rank the moments and save your clips. For that it gets text and numbers.</p>
            <ul className="mt-6 space-y-3 text-[15px]">
              {SENT.map((s) => (
                <li key={s} className="flex items-start gap-3">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                  {s}
                </li>
              ))}
            </ul>
            <div className="mt-8 border-t border-border pt-6 lg:mt-auto">
              <p className="text-[15px] text-muted">What it never gets</p>
              <ul className="mt-3 space-y-1">
                {NEVER.map((s) => (
                  <li key={s} className="display-md flex items-center gap-3 text-[clamp(1.6rem,2.4vw,2.1rem)]">
                    <X aria-hidden className="size-6 shrink-0 text-accent" strokeWidth={2.5} />
                    {s}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-[13.5px] leading-relaxed text-subtle">This is how Hilitr works by default. If you choose to upload a video instead, or import one through the server, that copy is stored there until you delete it.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
