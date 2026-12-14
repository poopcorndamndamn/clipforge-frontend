import { afterEach, describe, expect, it, vi } from "vitest";
import { HELPER_URL, HelperError, downloadWithHelper, helperAvailable } from "./helper";

type Reply = { status?: number; body?: unknown; blob?: Blob; stream?: Uint8Array[]; breakStreamAfter?: number } | Error;
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const ID = "a".repeat(32);

function status(extra: Record<string, unknown> = {}) {
  return { id: ID, status: "downloading", progress: 0.5, message: "Downloading 50%", title: "A title", duration_s: 61, size_bytes: 0, filename: "", error: "", ...extra };
}

/** Replaces fetch with a script of answers, in order, and records what was asked. */
function script(...replies: Reply[]) {
  const calls: { url: string; method: string }[] = [];
  const queue = [...replies];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: url.replace(HELPER_URL, ""), method: init?.method ?? "GET" });
      const next = queue.shift();
      if (!next) throw new Error(`unexpected request ${init?.method ?? "GET"} ${url}`);
      if (next instanceof Error) throw next;
      const code = next.status ?? 200;
      const chunks = next.stream;
      let sent = 0;
      const body = chunks
        ? new ReadableStream<Uint8Array>({
            pull(controller) {
              if (next.breakStreamAfter !== undefined && sent >= next.breakStreamAfter) return controller.error(new TypeError("network error"));
              const chunk = chunks[sent++];
              if (chunk) controller.enqueue(chunk);
              else controller.close();
            },
          })
        : null;
      return {
        ok: code >= 200 && code < 300,
        status: code,
        headers: new Headers({ "content-type": "video/mp4" }),
        body,
        json: async () => next.body,
        blob: async () => {
          if (chunks) throw new TypeError("Failed to fetch"); // what Chrome does for a big local response: the code must not rely on it
          return next.blob ?? new Blob();
        },
      } as unknown as Response;
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("helperAvailable", () => {
  it("is true when the CLIPFORGE helper answers", async () => {
    script({ body: { app: "clipforge-helper", version: 1 } });
    expect(await helperAvailable({ fresh: true })).toBe(true);
  });

  it("is false when nothing listens, the browser blocks the address, or another program answers", async () => {
    script(new TypeError("Failed to fetch"));
    expect(await helperAvailable({ fresh: true })).toBe(false);
    script({ body: { app: "something-else" } });
    expect(await helperAvailable({ fresh: true })).toBe(false);
    script({ status: 403, body: { error: { code: "bad_origin" } } });
    expect(await helperAvailable({ fresh: true })).toBe(false);
  });

  it("remembers the answer for a few seconds", async () => {
    const calls = script({ body: { app: "clipforge-helper" } });
    expect(await helperAvailable({ fresh: true })).toBe(true);
    expect(await helperAvailable()).toBe(true);
    expect(calls).toHaveLength(1);
  });
});

describe("downloadWithHelper", () => {
  it("starts the download, follows its progress and returns the finished video as a file", async () => {
    const video = new Blob(["fake video bytes"], { type: "video/mp4" });
    const calls = script(
      { status: 202, body: status({ status: "queued", progress: 0 }) },
      { body: status() },
      { body: status({ status: "ready", progress: 1, message: "Ready", filename: "A title.mp4", size_bytes: 16 }) },
      { blob: video },
    );
    const seen: [number, string][] = [];
    const got = await downloadWithHelper(YT, { onProgress: (f, m) => seen.push([f, m]) });
    expect(got.file.name).toBe("A title.mp4");
    expect(got.file.type).toBe("video/mp4");
    expect(got.file.size).toBe(16);
    expect(got.title).toBe("A title");
    expect(got.durationS).toBe(61);
    expect(seen[0]).toEqual([0.5, "Downloading 50%"]);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["POST /downloads", `GET /downloads/${ID}`, `GET /downloads/${ID}`, `GET /downloads/${ID}/file`]);
  });

  it("reads the finished video as a stream, never with blob() (which Chrome fails for big local responses)", async () => {
    const pieces = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5]), new Uint8Array([6])];
    script({ status: 202, body: status({ status: "queued" }) }, { body: status({ status: "ready", progress: 1, filename: "v.mp4", size_bytes: 6 }) }, { stream: pieces });
    const got = await downloadWithHelper(YT);
    expect(got.file.size).toBe(6);
    expect(Array.from(new Uint8Array(await got.file.arrayBuffer()))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("reports a stream that breaks halfway instead of returning a damaged file", async () => {
    script({ status: 202, body: status({ status: "queued" }) }, { body: status({ status: "ready", filename: "v.mp4" }) }, { stream: [new Uint8Array([1]), new Uint8Array([2])], breakStreamAfter: 1 });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ name: "HelperError", code: "read_failed" });
  });

  it("shows the helper's own reason when the download fails", async () => {
    script({ status: 202, body: status({ status: "queued" }) }, { body: status({ status: "failed", error: "That video is private." }) });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ name: "HelperError", code: "failed", message: "That video is private." });
  });

  it("explains a busy helper", async () => {
    script({ status: 409, body: { error: { code: "busy", message: "The helper is already downloading a video. Wait for it to finish." } } });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ code: "busy", message: expect.stringContaining("already downloading") });
  });

  it("says so when the helper window was closed halfway", async () => {
    script({ status: 202, body: status({ status: "queued" }) }, new TypeError("Failed to fetch"));
    const err = await downloadWithHelper(YT).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HelperError);
    expect((err as HelperError).code).toBe("unreachable");
  });

  it("stops the helper and deletes the half-made file when the user cancels", async () => {
    const ctl = new AbortController();
    const calls = script({ status: 202, body: status({ status: "queued" }) }, { status: 204 });
    const pending = downloadWithHelper(YT, { signal: ctl.signal });
    setTimeout(() => ctl.abort(), 50);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === `/downloads/${ID}`)).toBe(true));
  });
});
