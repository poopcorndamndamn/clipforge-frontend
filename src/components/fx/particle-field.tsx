"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { EXPORT_X } from "./constants";

/**
 * The particle field is a picture of what CLIPFORGE does, not decoration.
 *
 *  - "stream": a river of pale particles is raw footage. It flows toward a thin vertical export line. A handful of
 *    tight bundles inside the river are the moments the AI picked; they warm to ember as they approach the line and
 *    pass through it intact. Everything else dims on the far side. The reader's pointer pushes particles aside.
 *  - "ambient": the same river, sparse and slow, with no export line, for dense working screens.
 *
 * Canvas 2D with pre-rendered soft sprites and additive blending. Particle count scales with the viewport, the loop
 * pauses while the tab is hidden, and with prefers-reduced-motion it renders one settled frame instead of animating.
 */
type Variant = "stream" | "ambient";

const PALE: [number, number, number] = [196, 212, 236];
const EMBER: [number, number, number] = [255, 104, 54];

function makeSprite(rgb: [number, number, number]) {
  const s = 64;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},1)`);
  grad.addColorStop(0.22, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.55)`);
  grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  return c;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Biased random in [-1, 1]: most values near 0, so the river has a dense core and thin edges. */
const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export function ParticleField({ variant = "stream", className }: { variant?: Variant; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const stream = variant === "stream";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pale = makeSprite(PALE);
    const ember = makeSprite(EMBER);

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let running = false;
    let last = 0;
    let t = 0;

    // per-particle state
    let n = 0;
    let px = new Float32Array(0);
    let pz = new Float32Array(0);
    let po = new Float32Array(0); // lane offset in [-1, 1]
    let pp = new Float32Array(0); // phase
    let pox = new Float32Array(0); // pointer displacement
    let poy = new Float32Array(0);

    // bokeh: big soft lights, a fixed small set
    const bokeh = stream ? 16 : 6;
    const bkx = new Float32Array(bokeh);
    const bkv = new Float32Array(bokeh);
    const bko = new Float32Array(bokeh);
    const bkp = new Float32Array(bokeh);
    const bkr = new Float32Array(bokeh);
    const bka = new Float32Array(bokeh);

    // moment bundles (stream only)
    const GROUPS = 9;
    const PER = 40;
    const gx = new Float32Array(GROUPS);
    const go = new Float32Array(GROUPS);
    const gv = new Float32Array(GROUPS);
    const gdx = new Float32Array(GROUPS * PER);
    const gdy = new Float32Array(GROUPS * PER);

    const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, on: false };
    let scrollMix = 1; // global intensity driven by scroll
    let targetMix = 1;
    let focus = stream ? 0.64 : 0.5;
    let targetFocus = focus;

    const spread = () => (stream ? 0.2 : 0.42);
    const gateX = () => w * EXPORT_X;

    function laneY(off: number, x: number, ph: number) {
      const widen = stream ? 1 + smooth(gateX(), w, x) * 1.2 : 1;
      const base = focus * h + off * spread() * h * widen;
      return base + Math.sin(x * 0.0034 + t * 0.34 + off * 5 + ph) * 12 + Math.sin(x * 0.011 - t * 0.5 + ph * 2) * 4;
    }

    function seedGroup(i: number, fresh: boolean) {
      gx[i] = fresh ? Math.random() * w * 0.8 : -Math.random() * 200 - 60;
      go[i] = (Math.random() * 2 - 1) * 0.7;
      gv[i] = 34 + Math.random() * 18;
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = document.documentElement.clientWidth;
      h = window.innerHeight;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      canvas!.style.width = `${w}px`;
      canvas!.style.height = `${h}px`;
      const small = w < 700;
      const area = (w * h) / (stream ? 620 : 4200);
      n = Math.round(clamp(area, stream ? 520 : 120, stream ? 2400 : 420) * (small ? 0.55 : 1));
      px = new Float32Array(n);
      pz = new Float32Array(n);
      po = new Float32Array(n);
      pp = new Float32Array(n);
      pox = new Float32Array(n);
      poy = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        px[i] = Math.random() * w;
        pz[i] = 0.25 + Math.random() * 0.75;
        po[i] = Math.random() < 0.78 ? bell() : Math.random() * 2 - 1;
        pp[i] = Math.random() * 6.283;
      }
      for (let b = 0; b < bokeh; b++) {
        bkx[b] = Math.random() * (w + 240);
        bkv[b] = 8 + Math.random() * 14;
        bko[b] = (Math.random() * 2 - 1) * 1.1;
        bkp[b] = Math.random() * 6.283;
        bkr[b] = 70 + Math.random() * 150;
        bka[b] = 0.035 + Math.random() * 0.05;
      }
      if (stream) {
        for (let i = 0; i < GROUPS; i++) seedGroup(i, true);
        for (let k = 0; k < PER; k++) {
          // a bundle is a short taut strand: tightly spaced in x, almost flat in y
          for (let i = 0; i < GROUPS; i++) {
            gdx[i * PER + k] = k * 3.4 + Math.random() * 1.6;
            gdy[i * PER + k] = (Math.random() - 0.5) * 5;
          }
        }
      }
      canvas!.dataset.particles = String(n + (stream ? GROUPS * PER : 0));
    }

    function step(dt: number) {
      t += dt;
      scrollMix += (targetMix - scrollMix) * Math.min(1, dt * 4);
      focus += (targetFocus - focus) * Math.min(1, dt * 2.5);
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 14);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 14);
      const speed = stream ? 1 : 0.55;
      for (let i = 0; i < n; i++) {
        px[i] += (18 + pz[i] * 52) * speed * dt;
        if (px[i] > w + 24) {
          px[i] = -24;
          po[i] = Math.random() < 0.78 ? bell() : Math.random() * 2 - 1;
          pz[i] = 0.25 + Math.random() * 0.75;
        }
        pox[i] *= 0.9;
        poy[i] *= 0.9;
        if (pointer.on) {
          const x = px[i] + pox[i];
          const y = laneY(po[i], px[i], pp[i]) + poy[i];
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 22000) {
            const d = Math.sqrt(d2) || 1;
            const f = (1 - d / 148) * 3.2 * pz[i];
            pox[i] += (dx / d) * f;
            poy[i] += (dy / d) * f;
          }
        }
      }
      if (stream) {
        for (let i = 0; i < GROUPS; i++) {
          gx[i] += gv[i] * dt;
          if (gx[i] - PER * 3.4 > w + 40) seedGroup(i, false);
        }
      }
    }

    function draw() {
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      ctx!.globalCompositeOperation = "lighter";
      const gate = gateX();
      const mix = scrollMix;

      for (let i = 0; i < n; i++) {
        const z = pz[i];
        // depth: near particles (large z) are bigger, brighter and drift faster; far ones are fine dust
        let a = (0.16 + 0.62 * z * z) * (0.72 + 0.28 * Math.sin(t * 1.7 + pp[i] * 5));
        if (stream) a *= 1 - 0.74 * smooth(gate, gate + 90, px[i]);
        a *= mix;
        if (a < 0.015) continue;
        const x = px[i] + pox[i];
        const y = laneY(po[i], px[i], pp[i]) + poy[i];
        const s = 5 + 11 * z * z;
        ctx!.globalAlpha = a;
        ctx!.drawImage(pale, x - s / 2, y - s / 2, s, s);
      }

      // a few large, slow, out-of-focus lights in front of the river give the scene its depth
      for (let b = 0; b < bokeh; b++) {
        const bx = (((bkx[b] + t * bkv[b]) % (w + 240)) + w + 240) % (w + 240) - 120;
        const by = laneY(bko[b], bx, bkp[b]);
        const warm = stream && bx > gate - 120;
        ctx!.globalAlpha = bka[b] * mix * (stream ? 1 - 0.6 * smooth(gate, gate + 120, bx) : 1);
        const bs = bkr[b];
        ctx!.drawImage(warm ? ember : pale, bx - bs / 2, by - bs / 2, bs, bs);
      }

      if (stream) {
        for (let g = 0; g < GROUPS; g++) {
          for (let k = 0; k < PER; k++) {
            const x = gx[g] - gdx[g * PER + k];
            if (x < -10 || x > w + 10) continue;
            const y = laneY(go[g], x, 0) + gdy[g * PER + k];
            const warm = smooth(gate - 260, gate - 10, x);
            const after = smooth(gate, gate + 40, x);
            const edge = 1 - Math.abs(k / (PER - 1) - 0.5) * 0.9;
            const a = (0.35 + 0.65 * edge) * mix;
            const s = 6 + 5 * after + (1 - Math.abs(k / (PER - 1) - 0.5) * 2) * 3;
            if (warm < 1) {
              ctx!.globalAlpha = a * (1 - warm) * 0.9;
              ctx!.drawImage(pale, x - s / 2, y - s / 2, s, s);
            }
            if (warm > 0) {
              ctx!.globalAlpha = Math.min(1, a * (0.6 + 0.9 * warm + 0.4 * after));
              ctx!.drawImage(ember, x - s / 2, y - s / 2, s, s);
            }
          }
        }

        // the export line: a hairline with a soft vertical bloom, brightest where the river crosses it
        const gy0 = focus * h;
        const line = ctx!.createLinearGradient(0, 0, 0, h);
        const c = clamp(gy0 / h, 0.1, 0.9);
        line.addColorStop(0, "rgba(255,134,88,0)");
        line.addColorStop(c, `rgba(255,134,88,${0.55 * mix})`);
        line.addColorStop(1, "rgba(255,134,88,0)");
        ctx!.globalAlpha = 1;
        ctx!.fillStyle = line;
        ctx!.fillRect(gate - 0.5, 0, 1, h);
        const bloom = ctx!.createLinearGradient(gate - 46, 0, gate + 46, 0);
        bloom.addColorStop(0, "rgba(255,104,54,0)");
        bloom.addColorStop(0.5, `rgba(255,104,54,${0.07 * mix})`);
        bloom.addColorStop(1, "rgba(255,104,54,0)");
        ctx!.fillStyle = bloom;
        ctx!.fillRect(gate - 46, 0, 92, h);
      }
      ctx!.globalAlpha = 1;
      ctx!.globalCompositeOperation = "source-over";
    }

    function frame(now: number) {
      if (!running) return;
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || reduced) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function settle() {
      // reduced motion: advance the simulation off-screen so the single frame already looks populated
      for (let i = 0; i < 240; i++) step(1 / 30);
      draw();
    }

    function onScroll() {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const y = window.scrollY;
      if (stream) {
        // full strength over the hero, quiet behind reading text, back up for the closing call to action
        const away = smooth(0, window.innerHeight * 0.75, y);
        const home = smooth(window.innerHeight * 1.1, 0, max - y);
        targetMix = 1 - 0.76 * away + 0.7 * home * away;
        targetFocus = 0.64 - 0.14 * smooth(0, window.innerHeight, y);
      } else {
        targetMix = 0.5;
      }
      if (reduced) {
        scrollMix = targetMix;
        focus = targetFocus;
        draw();
      }
    }
    function onMove(e: PointerEvent) {
      pointer.on = true;
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
    }
    function onLeave() {
      pointer.on = false;
      pointer.tx = pointer.ty = -9999;
    }
    function onVisibility() {
      if (document.hidden) stop();
      else start();
    }
    function onResize() {
      resize();
      if (reduced) settle();
    }

    resize();
    onScroll();
    scrollMix = targetMix;
    focus = targetFocus;
    if (reduced) settle();
    else {
      for (let i = 0; i < 90; i++) step(1 / 30);
      start();
    }

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [variant]);

  return <canvas ref={ref} aria-hidden="true" data-field={variant} className={cn("pointer-events-none fixed inset-0 z-0", className)} />;
}
