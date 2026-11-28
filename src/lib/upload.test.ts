import { beforeEach, describe, expect, it, vi } from "vitest";
import { resumableUpload, uploadConfig, uploadKey } from "./upload";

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
const meta = { title: "Talk", source_type: "self_produced", provenance_notes: "" };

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
    const asset = await resumableUpload({ wid: "w", projectId: "p", file: file(10), meta, onProgress: (p) => progress.push(p.received) });
    expect(asset).toMatchObject({ id: "asset1" });
    expect(srv.sessions.get("up1")!.data).toEqual(Array.from({ length: 10 }, (_, i) => i % 251));
    expect(progress.at(-1)).toBe(10);
    expect(progress).toEqual([...progress].sort((a, b) => a - b)); // never goes backwards
  });

  it("retries transient failures (network drop, 503) without losing or duplicating data", async () => {
    const srv = fakeServer({ chunkSize: 4, failures: ["network", "500"] });
    vi.stubGlobal("fetch", srv.handler);
    const retries: number[] = [];
    await resumableUpload({ wid: "w", projectId: "p", file: file(10), meta, onProgress: (p) => p.retry && retries.push(p.retry.attempt) });
    expect(srv.sessions.get("up1")!.data.length).toBe(10);
    expect(retries.length).toBeGreaterThanOrEqual(2);
  });

  it("resyncs to the server's offset after a 409 instead of failing", async () => {
    const srv = fakeServer({ chunkSize: 4, failures: ["mismatch"] });
    vi.stubGlobal("fetch", srv.handler);
    await resumableUpload({ wid: "w", projectId: "p", file: file(10), meta });
    expect(srv.sessions.get("up1")!.data).toEqual(Array.from({ length: 10 }, (_, i) => i % 251));
  });

  it("resumes an earlier session for the same file after a reload", async () => {
    const srv = fakeServer({ chunkSize: 4 });
    vi.stubGlobal("fetch", srv.handler);
    const f = file(12);
    // a previous page load got 8 of 12 bytes in, then the tab closed
    srv.sessions.set("old", { size: 12, received: 8, data: Array.from({ length: 8 }, (_, i) => i % 251), status: "uploading" });
    localStorage.setItem(uploadKey("w", "p", f), "old");
    const phases: string[] = [];
    await resumableUpload({ wid: "w", projectId: "p", file: f, meta, onProgress: (p) => phases.push(p.phase) });
    expect(phases[0]).toBe("resuming");
    expect(srv.calls.filter((c) => c.startsWith("POST") && c.endsWith("/uploads"))).toHaveLength(0); // no new session was created
    expect(srv.calls.filter((c) => c.startsWith("PUT")).map((c) => c.split("offset=")[1])).toEqual(["8"]); // only the missing tail was sent
    expect(srv.sessions.get("old")!.data).toHaveLength(12);
    expect(localStorage.getItem(uploadKey("w", "p", f))).toBeNull(); // remembered id cleared on success
  });

  it("does not retry permanent errors", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${String(input)}`);
      return new Response(JSON.stringify({ error: { code: "file_too_large", message: "too big" } }), { status: 413, headers: { "content-type": "application/json" } });
    });
    await expect(resumableUpload({ wid: "w", projectId: "p", file: file(10), meta })).rejects.toMatchObject({ status: 413, code: "file_too_large" });
    expect(calls).toHaveLength(1);
  });
});
