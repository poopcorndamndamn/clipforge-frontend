import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRememberedUploads, resumableUpload, uploadConfig, uploadKey } from "./upload";

/** In-memory stand-in for the upload API, with switches to inject the failures real networks produce. */
function fakeServer(opts: { chunkSize: number; failures?: ("network" | "500" | "mismatch")[] }) {
  const sessions = new Map<string, { size: number; received: number; data: number[]; status: string }>();
  const failures = [...(opts.failures ?? [])];
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input), "http://x");
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.pathname}${url.search}`);
    const m = url.pathname.match(/\/uploads\/([^/]+)(\/chunk|\/complete)?$/);
    if (method === "POST" && url.pathname.endsWith("/uploads")) {
      const body = JSON.parse(String(init?.body));
      const id = `up${sessions.size + 1}`;
      sessions.set(id, { size: body.size_bytes, received: 0, data: [], status: "uploading" });
      return json(201, { id, chunk_size: opts.chunkSize, received_bytes: 0, size_bytes: body.size_bytes, status: "uploading" });
    }
    const s = m ? sessions.get(m[1]!) : undefined;
    if (!m || !s) return json(404, { error: { code: "not_found", message: "Upload not found" } });
    if (method === "GET") return json(200, { id: m[1], chunk_size: opts.chunkSize, received_bytes: s.received, size_bytes: s.size, status: s.status });
    if (m[2] === "/chunk") {
      const f = failures.shift();
      if (f === "network") throw new TypeError("Failed to fetch");
      if (f === "500") return json(503, { error: { code: "unavailable", message: "try again" } });
      const offset = Number(url.searchParams.get("offset"));
      if (f === "mismatch" || offset !== s.received) return json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: s.received } } });
      const bytes = new Uint8Array(init!.body as ArrayBuffer);
      s.data.push(...bytes);
      s.received += bytes.length;
      return json(200, { id: m[1], chunk_size: opts.chunkSize, received_bytes: s.received, size_bytes: s.size, status: "uploading" });
    }
    if (m[2] === "/complete") {
      if (s.received !== s.size) return json(409, { error: { code: "upload_incomplete", message: "incomplete" } });
      s.status = "complete";
      return json(200, { id: "asset1", title: "t", size_bytes: s.size });
    }
    return json(400, {});
  };
  return { handler, sessions, calls };
}

const file = (n: number) => new File([new Uint8Array(Array.from({ length: n }, (_, i) => i % 251))], "talk.mp4", { type: "video/mp4", lastModified: 1 });
const meta = { title: "Talk" };

beforeEach(() => {
  uploadConfig.baseDelayMs = 1;
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
});

describe("resumableUpload", () => {
  it("sends every byte in order and completes", async () => {
    const srv = fakeServer({ chunkSize: 4 });
    vi.stubGlobal("fetch", srv.handler);
    const progress: number[] = [];
    const asset = await resumableUpload({ userId: "u", projectId: "p", file: file(10), meta, onProgress: (p) => progress.push(p.received) });
    expect(asset).toMatchObject({ id: "asset1" });
    expect(srv.sessions.get("up1")!.data).toEqual(Array.from({ length: 10 }, (_, i) => i % 251));
    expect(progress.at(-1)).toBe(10);
    expect(progress).toEqual([...progress].sort((a, b) => a - b)); // never goes backwards
  });

  it("retries transient failures (network drop, 503) without losing or duplicating data", async () => {
    const srv = fakeServer({ chunkSize: 4, failures: ["network", "500"] });
    vi.stubGlobal("fetch", srv.handler);
    const retries: number[] = [];
    await resumableUpload({ userId: "u", projectId: "p", file: file(10), meta, onProgress: (p) => p.retry && retries.push(p.retry.attempt) });
    expect(srv.sessions.get("up1")!.data.length).toBe(10);
    expect(retries.length).toBeGreaterThanOrEqual(2);
  });

  it("resyncs to the server's offset after a 409 instead of failing", async () => {
    const srv = fakeServer({ chunkSize: 4, failures: ["mismatch"] });
    vi.stubGlobal("fetch", srv.handler);
    await resumableUpload({ userId: "u", projectId: "p", file: file(10), meta });
    expect(srv.sessions.get("up1")!.data).toEqual(Array.from({ length: 10 }, (_, i) => i % 251));
  });

  it("resumes an earlier session for the same file after a reload", async () => {
    const srv = fakeServer({ chunkSize: 4 });
    vi.stubGlobal("fetch", srv.handler);
    const f = file(12);
    // a previous page load got 8 of 12 bytes in, then the tab closed
    srv.sessions.set("old", { size: 12, received: 8, data: Array.from({ length: 8 }, (_, i) => i % 251), status: "uploading" });
    localStorage.setItem(uploadKey("u", "p", f), "old");
    const phases: string[] = [];
    await resumableUpload({ userId: "u", projectId: "p", file: f, meta, onProgress: (p) => phases.push(p.phase) });
    expect(phases[0]).toBe("resuming");
    expect(srv.calls.filter((c) => c.startsWith("POST") && c.endsWith("/uploads"))).toHaveLength(0); // no new session was created
    expect(srv.calls.filter((c) => c.startsWith("PUT")).map((c) => c.split("offset=")[1])).toEqual(["8"]); // only the missing tail was sent
    expect(srv.sessions.get("old")!.data).toHaveLength(12);
    expect(localStorage.getItem(uploadKey("u", "p", f))).toBeNull(); // remembered id cleared on success
  });

  describe("a misbehaving server never makes it loop", () => {
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    /** Server whose session reply and chunk reply are fully scripted. */
    function scripted(session: Record<string, unknown>, onChunk: (offset: number) => Response) {
      const chunkOffsets: number[] = [];
      vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input), "http://x");
        if ((init?.method ?? "GET") === "POST" && url.pathname.endsWith("/uploads")) return json(201, { id: "up1", size_bytes: 10, status: "uploading", received_bytes: 0, chunk_size: 4, ...session });
        if (url.pathname.endsWith("/chunk")) {
          const offset = Number(url.searchParams.get("offset"));
          chunkOffsets.push(offset);
          return onChunk(offset);
        }
        return json(404, { error: { code: "not_found", message: "no" } });
      });
      return chunkOffsets;
    }

    it.each([0, -4, 4.5, Number.NaN, null, "4", 65 * 1024 * 1024])("rejects chunk_size %j before sending anything", async (chunk_size) => {
      const offsets = scripted({ chunk_size }, () => json(200, {}));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets).toHaveLength(0);
    });

    it("rejects a missing chunk_size", async () => {
      const offsets = scripted({ chunk_size: undefined }, () => json(200, {}));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets).toHaveLength(0);
    });

    it("stops when a 200 reply does not move the offset forward", async () => {
      const offsets = scripted({}, (offset) => json(200, { id: "up1", chunk_size: 4, received_bytes: offset, size_bytes: 10, status: "uploading" }));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets).toEqual([0]);
    });

    it("stops when a reply claims more bytes than the file has", async () => {
      const offsets = scripted({}, () => json(200, { id: "up1", chunk_size: 4, received_bytes: 11, size_bytes: 10, status: "uploading" }));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets).toEqual([0]);
    });

    it("gives up after a bounded number of offset_mismatch answers that never move the offset", async () => {
      const offsets = scripted({}, () => json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: 0 } } }));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets.length).toBeLessThanOrEqual(8);
      expect(offsets.length).toBeGreaterThan(1);
    });

    it("gives up when two replicas keep sending the upload back and forth between two offsets", async () => {
      let flip = false;
      const offsets = scripted({}, () => json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: (flip = !flip) ? 4 : 0 } } }));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "bad_server_response" });
      expect(offsets.length).toBeLessThanOrEqual(52);
    });

    it("does not run out of resyncs while every one of them moves the upload further", async () => {
      // 120 one-byte chunks; every chunk is stored but its reply is "lost" (offset_mismatch naming the new offset)
      const total = 120;
      let stored = 0;
      const offsets = scripted({ size_bytes: total, chunk_size: 1 }, (offset) => {
        stored = Math.max(stored, offset + 1);
        return stored >= total ? json(200, { id: "up1", chunk_size: 1, received_bytes: total, size_bytes: total, status: "uploading" }) : json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: stored } } });
      });
      const asset = await resumableUpload({ userId: "u", projectId: "p", file: file(total), meta }).catch((e: unknown) => e);
      expect(asset).not.toMatchObject({ code: "bad_server_response" });
      expect(offsets.length).toBeGreaterThan(60);
    });

    it("refuses an offset_mismatch that names an impossible offset", async () => {
      const offsets = scripted({}, () => json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: 999 } } }));
      await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ code: "offset_mismatch" });
      expect(offsets).toEqual([0]);
    });

    it("can be cancelled while it waits between resync attempts", async () => {
      const ctl = new AbortController();
      uploadConfig.baseDelayMs = 50;
      scripted({}, () => json(409, { error: { code: "offset_mismatch", message: "wrong offset", details: { received_bytes: 0 } } }));
      const run = resumableUpload({ userId: "u", projectId: "p", file: file(10), meta, signal: ctl.signal });
      setTimeout(() => ctl.abort(), 20);
      await expect(run).rejects.toMatchObject({ code: "aborted" });
    });
  });

  it("forgets every remembered upload id on request", async () => {
    const srv = fakeServer({ chunkSize: 4 });
    vi.stubGlobal("fetch", srv.handler);
    const keys = new Map<string, string>([
      ["cf:upload:u:p:a.mp4:1:1", "x"],
      ["cf:upload:v:q:b.mp4:2:2", "y"],
      ["other", "z"],
    ]);
    vi.stubGlobal("localStorage", {
      get length() {
        return keys.size;
      },
      key: (i: number) => [...keys.keys()][i] ?? null,
      getItem: (k: string) => keys.get(k) ?? null,
      setItem: (k: string, v: string) => keys.set(k, v),
      removeItem: (k: string) => keys.delete(k),
    });
    clearRememberedUploads();
    expect([...keys.keys()]).toEqual(["other"]);
  });

  it("does not retry permanent errors", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${String(input)}`);
      return new Response(JSON.stringify({ error: { code: "file_too_large", message: "too big" } }), { status: 413, headers: { "content-type": "application/json" } });
    });
    await expect(resumableUpload({ userId: "u", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ status: 413, code: "file_too_large" });
    expect(calls).toHaveLength(1);
  });
});
