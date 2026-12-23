/**
 * Incremental SHA-256. WebCrypto can only hash a whole buffer at once, which for a finished MP4 means a second full copy of the
 * file in memory. This hashes a Blob a slice at a time, so the extra memory is one slice.
 */

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** The first `count` prime numbers. */
function primes(count: number): number[] {
  const out: number[] = [];
  for (let n = 2; out.length < count; n++) if (out.every((p) => n % p !== 0)) out.push(n);
  return out;
}

const PRIMES = primes(64);
/** Round constants: the first 32 bits of the fractional parts of the cube roots of the first 64 primes (FIPS 180-4, 4.2.2). */
const K = Uint32Array.from(PRIMES, (p) => Math.floor((Math.cbrt(p) % 1) * 2 ** 32));
/** Start values: the first 32 bits of the fractional parts of the square roots of the first 8 primes (FIPS 180-4, 5.3.3). */
const H0 = Uint32Array.from(PRIMES.slice(0, 8), (p) => Math.floor((Math.sqrt(p) % 1) * 2 ** 32));

export class Sha256 {
  private readonly h = Uint32Array.from(H0);
  private readonly w = new Uint32Array(64);
  private readonly tail = new Uint8Array(64);
  private tailLen = 0;
  private length = 0;

  update(data: Uint8Array): this {
    this.length += data.length;
    let at = 0;
    if (this.tailLen > 0) {
      const take = Math.min(64 - this.tailLen, data.length);
      this.tail.set(data.subarray(0, take), this.tailLen);
      this.tailLen += take;
      at = take;
      if (this.tailLen < 64) return this;
      this.block(this.tail, 0);
      this.tailLen = 0;
    }
    for (; at + 64 <= data.length; at += 64) this.block(data, at);
    if (at < data.length) {
      this.tail.set(data.subarray(at), 0);
      this.tailLen = data.length - at;
    }
    return this;
  }

  /** The finished hash as lowercase hex. The instance cannot be used afterwards. */
  digestHex(): string {
    const bits = this.length * 8;
    const pad = new Uint8Array(this.tailLen < 56 ? 64 : 128);
    pad.set(this.tail.subarray(0, this.tailLen));
    pad[this.tailLen] = 0x80;
    const view = new DataView(pad.buffer);
    view.setUint32(pad.length - 8, Math.floor(bits / 2 ** 32));
    view.setUint32(pad.length - 4, bits >>> 0);
    for (let i = 0; i < pad.length; i += 64) this.block(pad, i);
    return [...this.h].map((x) => x.toString(16).padStart(8, "0")).join("");
  }

  private block(data: Uint8Array, offset: number): void {
    const d = data;
    let o = offset;
    const w = this.w;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (d[o]! << 24) | (d[o + 1]! << 16) | (d[o + 2]! << 8) | d[o + 3]!;
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!;
      const b = w[i - 2]!;
      w[i] = w[i - 16]! + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7]! + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10));
    }
    const hs = this.h;
    let a = hs[0]!;
    let b = hs[1]!;
    let c = hs[2]!;
    let dd = hs[3]!;
    let e = hs[4]!;
    let f = hs[5]!;
    let g = hs[6]!;
    let h = hs[7]!;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g;
      g = f;
      f = e;
      e = (dd + t1) | 0;
      dd = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    hs[0] = hs[0]! + a;
    hs[1] = hs[1]! + b;
    hs[2] = hs[2]! + c;
    hs[3] = hs[3]! + dd;
    hs[4] = hs[4]! + e;
    hs[5] = hs[5]! + f;
    hs[6] = hs[6]! + g;
    hs[7] = hs[7]! + h;
  }
}

/** SHA-256 of a Blob read `slice` bytes at a time (never the whole file at once). */
export async function sha256OfBlob(blob: Blob, slice = 8 * 1024 * 1024): Promise<string> {
  const hash = new Sha256();
  for (let at = 0; at < blob.size; at += slice) hash.update(new Uint8Array(await blob.slice(at, at + slice).arrayBuffer()));
  return hash.digestHex();
}
