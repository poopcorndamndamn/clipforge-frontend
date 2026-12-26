import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Sha256, sha256OfBlob } from "./sha256";

const reference = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const pattern = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 0xff);

describe("Sha256", () => {
  it("matches the published test vectors", () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(new Sha256().update(text("")).digestHex()).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(new Sha256().update(text("abc")).digestHex()).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(new Sha256().update(text("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).digestHex()).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });

  it.each([0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 1000, 65_537])("matches node's SHA-256 for %i bytes", (n) => {
    const bytes = pattern(n);
    expect(new Sha256().update(bytes).digestHex()).toBe(reference(bytes));
  });

  it("gives the same answer however the input is cut into pieces", () => {
    const bytes = pattern(5000);
    for (const step of [1, 3, 17, 63, 64, 65, 1000]) {
      const hash = new Sha256();
      for (let at = 0; at < bytes.length; at += step) hash.update(bytes.subarray(at, at + step));
      expect(hash.digestHex(), `step ${step}`).toBe(reference(bytes));
    }
  });
});

describe("sha256OfBlob", () => {
  it("hashes a blob slice by slice", async () => {
    const bytes = pattern(100_003);
    const blob = new Blob([bytes]);
    expect(await sha256OfBlob(blob, 4096)).toBe(reference(bytes));
    expect(await sha256OfBlob(blob, 7777)).toBe(reference(bytes));
  });

  it("hashes an empty blob", async () => {
    expect(await sha256OfBlob(new Blob([]))).toBe(reference(new Uint8Array()));
  });
});
