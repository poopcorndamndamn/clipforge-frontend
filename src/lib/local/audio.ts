/** Pure audio helpers for the in-browser analysis: down-mixing, resampling to 16 kHz, silence and energy measurement. */

export const WHISPER_RATE = 16000;

/** Average all channels into one. */
export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0]!;
  const n = channels[0]!.length;
  const out = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) out[i]! += ch[i]!;
  const k = 1 / channels.length;
  for (let i = 0; i < n; i++) out[i]! *= k;
  return out;
}

/**
 * Streaming box-filter resampler to 16 kHz. Each output sample is the average of the input samples it covers (with
 * fractional weights at the edges), which is plenty for speech recognition and needs no per-packet audio contexts.
 */
export class Resampler16k {
  private readonly ratio: number;
  private acc = 0;
  private cov = 0;

  constructor(inputRate: number) {
    this.ratio = inputRate / WHISPER_RATE;
  }

  push(input: Float32Array): Float32Array {
    if (this.ratio === 1) return input;
    const out = new Float32Array(Math.ceil(input.length / this.ratio) + 1);
    let n = 0;
    for (let i = 0; i < input.length; i++) {
      const x = input[i]!;
      let w = 1;
      while (w > 1e-9) {
        const take = Math.min(w, this.ratio - this.cov);
        this.acc += x * take;
        this.cov += take;
        w -= take;
        if (this.cov >= this.ratio - 1e-9) {
          out[n++] = this.acc / this.ratio;
          this.acc = 0;
          this.cov = 0;
        }
      }
    }
    return out.subarray(0, n);
  }
}

export function rmsDb(samples: Float32Array, from = 0, to = samples.length): number {
  const a = Math.max(0, from);
  const b = Math.min(samples.length, to);
  if (b <= a) return -120;
  let sum = 0;
  for (let i = a; i < b; i++) sum += samples[i]! * samples[i]!;
  return 20 * Math.log10(Math.sqrt(sum / (b - a)) + 1e-9);
}

/** Finds quiet stretches (same rule as the server: 0.1 s frames, at least 0.6 s long, below -38 dB). */
export class SilenceTracker {
  readonly intervals: [number, number][] = [];
  private frame = 0; // samples in the current 0.1 s frame
  private sum = 0;
  private index = 0; // frames completed
  private quietSince: number | null = null;
  private static readonly HOP = WHISPER_RATE / 10;

  constructor(
    private readonly offsetS = 0,
    private readonly minS = 0.6,
    private readonly threshDb = -38,
  ) {}

  push(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]!;
      this.sum += s * s;
      if (++this.frame === SilenceTracker.HOP) {
        const db = 20 * Math.log10(Math.sqrt(this.sum / this.frame) + 1e-9);
        const quiet = db < this.threshDb;
        if (quiet && this.quietSince === null) this.quietSince = this.index;
        else if (!quiet && this.quietSince !== null) this.close(this.index);
        this.index++;
        this.frame = 0;
        this.sum = 0;
      }
    }
  }

  finish(): [number, number][] {
    if (this.quietSince !== null) this.close(this.index);
    return this.intervals;
  }

  private close(endFrame: number): void {
    const start = (this.quietSince ?? endFrame) * 0.1;
    const end = endFrame * 0.1;
    if (end - start >= this.minS) this.intervals.push([round(this.offsetS + start), round(this.offsetS + end)]);
    this.quietSince = null;
  }
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Index of the quietest 0.3 s window between `fromS` and `toS`, so a block never cuts a word in half. */
export function quietestCut(samples: Float32Array, fromS: number, toS: number): number {
  const win = Math.round(0.3 * WHISPER_RATE);
  const step = Math.round(0.1 * WHISPER_RATE);
  let best = Math.round(((fromS + toS) / 2) * WHISPER_RATE);
  let bestDb = Infinity;
  const end = Math.min(samples.length - win, Math.round(toS * WHISPER_RATE));
  for (let i = Math.round(fromS * WHISPER_RATE); i <= end; i += step) {
    const db = rmsDb(samples, i, i + win);
    if (db < bestDb) {
      bestDb = db;
      best = i + (win >> 1);
    }
  }
  return Math.min(Math.max(best, step), samples.length);
}
