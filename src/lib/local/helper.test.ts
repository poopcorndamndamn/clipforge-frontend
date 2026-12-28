import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HELPER_URL, HelperError, canInstallHelper, downloadWithHelper, forgetHelperCheck, helperAvailable, watchLocalAccess } from "./helper";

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

const HELLO: Reply = { body: { app: "clipforge-helper", version: 1, busy: false, max_height: 1080 } };

beforeEach(() => forgetHelperCheck());
afterEach(() => vi.unstubAllGlobals());

describe("helperAvailable", () => {
  it("is true when the Hilitr helper answers", async () => {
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

  it.each([
    ["no version", { app: "clipforge-helper" }],
    ["a text version", { app: "clipforge-helper", version: "1" }],
    ["a fractional version", { app: "clipforge-helper", version: 1.5 }],
    ["version zero", { app: "clipforge-helper", version: 0 }],
    ["a non-boolean busy flag", { app: "clipforge-helper", version: 1, busy: "no" }],
    ["a list", ["clipforge-helper"]],
    ["null", null],
    ["a string", "clipforge-helper"],
  ])("refuses an answer with %s", async (_name, body) => {
    script({ body });
    expect(await helperAvailable({ fresh: true })).toBe(false);
  });

  it("works with only the headers a cross-origin page can see (no Access-Control-Allow-Origin is exposed to scripts)", async () => {
    vi.stubGlobal("location", { origin: "https://app.example" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ app: "clipforge-helper", version: 1 }) }) as unknown as Response),
    );
    expect(await helperAvailable({ fresh: true })).toBe(true);
  });

  it("remembers the answer for a few seconds", async () => {
    const calls = script({ body: { app: "clipforge-helper", version: 1 } });
    expect(await helperAvailable({ fresh: true })).toBe(true);
    expect(await helperAvailable()).toBe(true);
    expect(calls).toHaveLength(1);
  });
});

describe("downloadWithHelper", () => {
  it("starts the download, follows its progress and returns the finished video as a file", async () => {
    const video = new Blob(["fake video bytes"], { type: "video/mp4" });
    const calls = script(
      HELLO,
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
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["GET /hello", "POST /downloads", `GET /downloads/${ID}`, `GET /downloads/${ID}`, `GET /downloads/${ID}/file`]);
  });

  it("reads the finished video as a stream, never with blob() (which Chrome fails for big local responses)", async () => {
    const pieces = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5]), new Uint8Array([6])];
    script(HELLO, { status: 202, body: status({ status: "queued" }) }, { body: status({ status: "ready", progress: 1, filename: "v.mp4", size_bytes: 6 }) }, { stream: pieces });
    const got = await downloadWithHelper(YT);
    expect(got.file.size).toBe(6);
    expect(Array.from(new Uint8Array(await got.file.arrayBuffer()))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("reports a stream that breaks halfway instead of returning a damaged file", async () => {
    script(HELLO, { status: 202, body: status({ status: "queued" }) }, { body: status({ status: "ready", filename: "v.mp4" }) }, { stream: [new Uint8Array([1]), new Uint8Array([2])], breakStreamAfter: 1 });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ name: "HelperError", code: "read_failed" });
  });

  it("shows the helper's own reason when the download fails", async () => {
    script(HELLO, { status: 202, body: status({ status: "queued" }) }, { body: status({ status: "failed", error: "That video is private." }) });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ name: "HelperError", code: "failed", message: "That video is private." });
  });

  it("explains a busy helper", async () => {
    script(HELLO, { status: 409, body: { error: { code: "busy", message: "The helper is already downloading a video. Wait for it to finish." } } });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ code: "busy", message: expect.stringContaining("already downloading") });
  });

  it("says so when the helper window was closed halfway", async () => {
    script(HELLO, { status: 202, body: status({ status: "queued" }) }, new TypeError("Failed to fetch"));
    const err = await downloadWithHelper(YT).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HelperError);
    expect((err as HelperError).code).toBe("unreachable");
  });

  it("sends nothing, not even the link, to a listener that does not answer like the helper", async () => {
    const calls = script({ body: { app: "something-else", version: 1 } });
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ name: "HelperError", code: "unreachable" });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(["GET /hello"]);
  });

  it("refuses a finished 'video' that is really a web page or JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const path = url.replace(HELPER_URL, "");
        const ok = (body: unknown, type = "application/json") => ({ ok: true, status: 200, headers: new Headers({ "content-type": type }), body: null, json: async () => body }) as unknown as Response;
        if (path === "/hello") return ok({ app: "clipforge-helper", version: 1 });
        if (path === "/downloads") return ok(status({ status: "ready", filename: "v.mp4" }));
        if (path === `/downloads/${ID}`) return ok(status({ status: "ready", filename: "v.mp4" }));
        return ok(null, "text/html");
      }),
    );
    await expect(downloadWithHelper(YT)).rejects.toMatchObject({ code: "not_a_video" });
  });

  it("stops the helper and deletes the half-made file when the user cancels", async () => {
    const ctl = new AbortController();
    const calls = script(HELLO, { status: 202, body: status({ status: "queued" }) }, { status: 204 });
    const pending = downloadWithHelper(YT, { signal: ctl.signal });
    setTimeout(() => ctl.abort(), 50);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === `/downloads/${ID}`)).toBe(true));
  });
});

describe("canInstallHelper", () => {
  it("offers the Windows installer on Windows only", () => {
    expect(canInstallHelper("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0")).toBe(true);
    expect(canInstallHelper("Mozilla/5.0 (Linux; Android 15; Pixel 7) Mobile Chrome/140.0")).toBe(false);
    expect(canInstallHelper("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari")).toBe(false);
    expect(canInstallHelper("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari")).toBe(false);
    expect(canInstallHelper("")).toBe(false);
  });
});

describe("watchLocalAccess", () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** A browser that knows only `knownName`, and a way to change what the person has chosen for it. */
  function browser(knownName: string, state: PermissionState) {
    const permission = Object.assign(new EventTarget(), { state });
    vi.stubGlobal("navigator", {
      permissions: {
        query: vi.fn(async ({ name }: { name: string }) => {
          if (name !== knownName) throw new TypeError(`unknown permission ${name}`);
          return permission;
        }),
      },
    });
    return (next: PermissionState) => {
      permission.state = next;
      permission.dispatchEvent(new Event("change"));
    };
  }

  it.each(["loopback-network", "local-network-access"])("reports a refusal under the name %s, and when it is lifted", async (name) => {
    const change = browser(name, "denied");
    const seen: boolean[] = [];
    watchLocalAccess((blocked) => seen.push(blocked));
    await settle();
    change("granted");
    expect(seen).toEqual([true, false]);
  });

  it("is not blocked while the browser has not asked yet", async () => {
    browser("loopback-network", "prompt");
    const seen: boolean[] = [];
    watchLocalAccess((blocked) => seen.push(blocked));
    await settle();
    expect(seen).toEqual([false]);
  });

  it("says nothing in a browser without the permission", async () => {
    browser("something-else", "denied");
    const seen: boolean[] = [];
    watchLocalAccess((blocked) => seen.push(blocked));
    await settle();
    expect(seen).toEqual([]);
  });

  it("says nothing after it is stopped", async () => {
    const change = browser("loopback-network", "denied");
    const seen: boolean[] = [];
    const stop = watchLocalAccess((blocked) => seen.push(blocked));
    await settle();
    stop();
    change("granted");
    expect(seen).toEqual([true]);
  });
});
