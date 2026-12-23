/**
 * What the on-device renderer needs beyond the picture: intro and outro cards, a sound bed (music, voice-over, dub), B-roll pictures.
 * The server makes them when the export is requested (so music and voices sound the same as on a server render) and the browser
 * fetches them here.
 */

export interface Bed {
  sr: number;
  channels: Float32Array[];
}

export interface RenderExtras {
  introS: number;
  outroS: number;
  intro: ImageBitmap | null;
  outro: ImageBitmap | null;
  bed: Bed | null;
  /** [start, end, gain] on the finished timeline: how loud the original voice is allowed to be. */
  duck: [number, number, number][];
  /** `at` is on the clip's own timeline (after the intro). */
  broll: { at: number; dur: number; image: ImageBitmap }[];
}

export interface ExtrasPlan {
  intro_s: number;
  outro_s: number;
  intro: string | null;
  outro: string | null;
  bed: string | null;
  duck: number[][];
  broll: { name: string; at: number; dur: number }[];
  notes?: string[];
}

/** Reads a 16-bit PCM WAV file (what the server writes) into float channels. */
export function parseWav(buf: ArrayBuffer): Bed {
  const v = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (buf.byteLength < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("The sound file is not a WAV file.");
  let pos = 12;
  let channels = 0;
  let sr = 0;
  let bits = 0;
  while (pos + 8 <= buf.byteLength) {
    const id = tag(pos);
    const size = v.getUint32(pos + 4, true);
    if (id === "fmt ") {
      channels = v.getUint16(pos + 10, true);
      sr = v.getUint32(pos + 12, true);
      bits = v.getUint16(pos + 22, true);
    } else if (id === "data") {
      if (bits !== 16 || channels < 1 || sr < 1) throw new Error("Only 16-bit WAV sound can be read.");
      const frames = Math.floor(Math.min(size, buf.byteLength - pos - 8) / (2 * channels));
      const out = Array.from({ length: channels }, () => new Float32Array(frames));
      let o = pos + 8;
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < channels; c++) {
          out[c]![i] = v.getInt16(o, true) / 32768;
          o += 2;
        }
      }
      return { sr, channels: out };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error("The WAV file has no sound data.");
}

async function bitmap(url: string, made: ImageBitmap[]): Promise<ImageBitmap> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`Could not load a picture for this clip (${res.status}).`);
  const image = await createImageBitmap(await res.blob());
  made.push(image);
  return image;
}

/** Downloads everything an export's `extras_plan` names. If any part fails, the pictures already made are freed before the error is thrown. */
export async function loadExtras(exportId: string, plan: ExtrasPlan): Promise<RenderExtras> {
  const base = `/api/exports/${exportId}/extras`;
  const made: ImageBitmap[] = [];
  // allSettled, not all: every download finishes (or fails) before cleanup, so no picture is made after the others were freed.
  const [intro, outro, broll, bed] = await Promise.allSettled([
    plan.intro ? bitmap(`${base}/${plan.intro}`, made) : null,
    plan.outro ? bitmap(`${base}/${plan.outro}`, made) : null,
    Promise.all(plan.broll.map(async (b) => ({ at: b.at, dur: b.dur, image: await bitmap(`${base}/${b.name}`, made) }))),
    plan.bed
      ? fetch(`${base}/${plan.bed}`, { credentials: "include" }).then(async (r) => {
          if (!r.ok) throw new Error(`Could not load the music and voices for this clip (${r.status}).`);
          return parseWav(await r.arrayBuffer());
        })
      : null,
  ]);
  if (intro.status === "fulfilled" && outro.status === "fulfilled" && broll.status === "fulfilled" && bed.status === "fulfilled") {
    return { introS: plan.intro_s, outroS: plan.outro_s, intro: intro.value, outro: outro.value, bed: bed.value, duck: plan.duck.map((d) => [d[0]!, d[1]!, d[2]!]), broll: broll.value };
  }
  for (const image of made) image.close();
  const failed = [intro, outro, broll, bed].find((r): r is PromiseRejectedResult => r.status === "rejected");
  throw failed?.reason instanceof Error ? failed.reason : new Error("Could not load what this clip needs.");
}

/** The original voice's gain at time `t` of the finished clip. */
export function gainAt(duck: [number, number, number][], t: number): number {
  for (const [a, b, g] of duck) if (t >= a && t < b) return g;
  return 1;
}

/** One sample of the bed at time `t` (nearest sample; the bed may have fewer channels than asked for). */
export function bedAt(bed: Bed, channel: number, t: number): number {
  const data = bed.channels[Math.min(channel, bed.channels.length - 1)]!;
  const i = Math.round(t * bed.sr);
  return i >= 0 && i < data.length ? data[i]! : 0;
}
