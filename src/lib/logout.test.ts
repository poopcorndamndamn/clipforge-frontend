import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOGOUT_FAILED_MESSAGE, endSession } from "./logout";
import { SESSION_ENDED_EVENT, listenSessionSignals, postSessionSignal, type SessionSignal } from "./session-sync";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let events: string[];
let storage: Map<string, string>;

beforeEach(() => {
  events = [];
  storage = new Map([
    ["cf:upload:u1:p1:movie.mp4:10:1", "upload-id"],
    ["clipforge.device.verdict.v1", "{}"],
  ]);
  vi.stubGlobal("window", { dispatchEvent: (e: Event) => (events.push(e.type), true) });
  vi.stubGlobal("localStorage", {
    get length() {
      return storage.size;
    },
    key: (i: number) => [...storage.keys()][i] ?? null,
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** Listens on a raw channel, the way another tab would, and records the signals it hears. */
function observe() {
  const heard: unknown[] = [];
  const ch = new BroadcastChannel("hilitr-session");
  ch.onmessage = (e: MessageEvent) => heard.push((e.data as { signal: unknown }).signal);
  return { heard, stop: () => ch.close() };
}

describe("endSession", () => {
  it("signs out, stops on-device work, forgets remembered uploads and tells other tabs", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => (calls.push(`${init?.method} ${String(input)}`), json(200, {})));
    const tabs = observe();
    const result = await endSession({ retryDelayMs: 1 });
    await new Promise((r) => setTimeout(r, 20));
    tabs.stop();
    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(["POST /api/auth/logout"]);
    expect(events).toContain(SESSION_ENDED_EVENT);
    expect([...storage.keys()]).toEqual(["clipforge.device.verdict.v1"]);
    expect(tabs.heard).toEqual([{ type: "logout" }]);
  });

  it("treats a 401 as already signed out", async () => {
    vi.stubGlobal("fetch", async () => json(401, { error: { code: "unauthorized", message: "no" } }));
    await expect(endSession({ retryDelayMs: 1 })).resolves.toEqual({ ok: true });
  });

  it("retries once after a network failure and succeeds", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () => {
      if (++n === 1) throw new TypeError("Failed to fetch");
      return json(200, {});
    });
    await expect(endSession({ retryDelayMs: 1 })).resolves.toEqual({ ok: true });
    expect(n).toBe(2);
  });

  it("reports the failure when the server cannot be reached twice, leaves this device untouched, and does not tell other tabs they are signed out", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () => {
      n++;
      throw new TypeError("Failed to fetch");
    });
    const tabs = observe();
    const result = await endSession({ retryDelayMs: 1 });
    await new Promise((r) => setTimeout(r, 20));
    tabs.stop();
    expect(n).toBe(2);
    expect(result).toEqual({ ok: false, message: LOGOUT_FAILED_MESSAGE });
    expect([...storage.keys()].sort()).toEqual(["cf:upload:u1:p1:movie.mp4:10:1", "clipforge.device.verdict.v1"]);
    expect(events).not.toContain(SESSION_ENDED_EVENT);
    expect(tabs.heard).toEqual([]);
  });

  it("reports a server error (5xx) the same way", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () => (n++, json(503, { error: { code: "unavailable", message: "later" } })));
    const result = await endSession({ retryDelayMs: 1 });
    expect(n).toBe(2);
    expect(result.ok).toBe(false);
  });
});

describe("session signals between tabs", () => {
  it("another tab hears a logout and a login; the sending tab does not hear itself", async () => {
    const heard: SessionSignal[] = [];
    const stop = listenSessionSignals((s) => heard.push(s));
    postSessionSignal({ type: "logout" }); // sent by this same tab: ignored
    // A message from another tab has a different tab id.
    const other = new BroadcastChannel("hilitr-session");
    other.postMessage({ tab: "some-other-tab", at: Date.now(), signal: { type: "login", userId: "u2" } });
    other.postMessage({ tab: "some-other-tab", at: Date.now(), signal: { type: "logout" } });
    await new Promise((r) => setTimeout(r, 30));
    other.close();
    stop();
    expect(heard).toEqual([{ type: "login", userId: "u2" }, { type: "logout" }]);
  });

  it("ignores malformed messages", async () => {
    const heard: SessionSignal[] = [];
    const stop = listenSessionSignals((s) => heard.push(s));
    const other = new BroadcastChannel("hilitr-session");
    for (const bad of [null, "logout", 5, { tab: "x" }, { tab: "x", at: 1, signal: { type: "login" } }, { tab: "x", at: 1, signal: { type: "login", userId: "" } }, { tab: "x", at: 1, signal: { type: "explode" } }, { tab: 7, at: 1, signal: { type: "logout" } }]) other.postMessage(bad);
    await new Promise((r) => setTimeout(r, 30));
    other.close();
    stop();
    expect(heard).toEqual([]);
  });
});
