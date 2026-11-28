"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(200, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

type Point = { label: string; value: number };

/** Responsive SVG area chart with keyboard-accessible hover readout. No chart library needed. */
export function AreaChart({
  data,
  height = 200,
  format = (v: number) => String(Math.round(v)),
  tone = "var(--accent)",
  ariaLabel,
}: {
  data: Point[];
  height?: number;
  format?: (v: number) => string;
  tone?: string;
  ariaLabel: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId();
  const pad = { l: 40, r: 8, t: 12, b: 24 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const niceMax = Math.ceil(max / 4) * 4 || 4;
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / niceMax) * ih;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = data.length ? `${line} L${x(data.length - 1).toFixed(1)},${pad.t + ih} L${x(0).toFixed(1)},${pad.t + ih} Z` : "";
  const ticks = [0, 0.5, 1].map((t) => t * niceMax);
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(iw / 80)));

  const onMove = (clientX: number, rect: DOMRect) => {
    const rel = clientX - rect.left - pad.l;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round((rel / iw) * (data.length - 1)))));
  };
  const hv = hover != null ? data[hover] : null;

  return (
    <div ref={ref} className="relative w-full select-none">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onMouseMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(data.length - 1)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
          if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
        }}
        className="overflow-visible rounded focus-visible:outline-2 focus-visible:outline-accent"
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={tone} stopOpacity="0.28" />
            <stop offset="100%" stopColor={tone} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-subtle font-mono text-[10px]">
              {format(t)}
            </text>
          </g>
        ))}
        {area && <path d={area} fill={`url(#${gid})`} className="animate-[cf-fade_700ms_var(--ease-out)_200ms_both]" />}
        {line && (
          <path d={line} pathLength={1} fill="none" stroke={tone} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="[stroke-dasharray:1] animate-[cf-draw_1100ms_var(--ease-in-out)_both]" />
        )}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.label} x={x(i)} y={height - 6} textAnchor="middle" className="fill-subtle font-mono text-[10px]">
              {d.label}
            </text>
          ) : null,
        )}
        {hover != null && hv && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--border-strong)" />
            <circle cx={x(hover)} cy={y(hv.value)} r={4} fill="var(--bg)" stroke={tone} strokeWidth={2} />
          </g>
        )}
      </svg>
      {hv && hover != null && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-lg border border-border bg-surface-3 px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: Math.min(Math.max(x(hover) - 50, 0), width - 110) }}
        >
          <div className="text-subtle">{hv.label}</div>
          <div className="tabular font-semibold">{format(hv.value)}</div>
        </div>
      )}
    </div>
  );
}

/** Stacked daily bars (e.g. succeeded vs failed jobs). */
export function StackedBars({
  data,
  height = 120,
  ariaLabel,
}: {
  data: { label: string; a: number; b: number }[];
  height?: number;
  ariaLabel: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.a + d.b));
  return (
    <div role="img" aria-label={ariaLabel} className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => {
        const h = ((d.a + d.b) / max) * (height - 18);
        return (
          <div key={d.label} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end" style={{ "--i": i } as React.CSSProperties} title={`${d.label}: ${d.a} done${d.b ? `, ${d.b} failed` : ""}`}>
            <div className="flex w-full origin-bottom animate-[cf-grow_520ms_var(--ease-out)_both] flex-col justify-end overflow-hidden rounded-[3px] [animation-delay:calc(var(--i)*28ms)]" style={{ height: Math.max(h, d.a + d.b ? 3 : 2) }}>
              {d.b > 0 && <div className="bg-danger/80" style={{ height: `${(d.b / (d.a + d.b)) * 100}%` }} />}
              <div className={cn("flex-1", d.a + d.b === 0 ? "bg-surface-3" : "bg-accent/85 transition-colors duration-150 group-hover:bg-accent")} />
            </div>
            <span className="mt-1 font-mono text-[10px] text-subtle">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function BarList({ items, format = (v: number) => String(v), tone = "bg-accent" }: { items: { label: string; value: number }[]; format?: (v: number) => string; tone?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between text-[13px]">
            <span className="truncate">{it.label}</span>
            <span className="tabular text-muted">{format(it.value)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className={cn("h-full w-full origin-left rounded-full transition-transform duration-700 ease-[var(--ease-out)]", tone)} style={{ transform: `scaleX(${it.value / max})` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const w = 96;
  const h = 28;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(" ");
  return (
    <svg width={w} height={h} className={className} aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
