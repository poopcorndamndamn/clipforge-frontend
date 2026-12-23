import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, REAUTH_MESSAGE, api, errorMessage, isReauthRequired } from "./api";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const errorBody = (code: string, message = "nope") => ({ error: { code, message } });

let events: string[];

beforeEach(() => {
  events = [];
  vi.stubGlobal("window", { dispatchEvent: (e: Event) => (events.push(e.type), true) });
});
afterEach(() => vi.unstubAllGlobals());

describe("api request errors", () => {
  it("maps the server's error body to an ApiError", async () => {
    vi.stubGlobal("fetch", async () => json(422, { error: { code: "invalid", message: "Bad value", details: { field: "x" } } }));
    const err = await api.get("/things").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: "invalid", message: "Bad value", details: { field: "x" } });
    expect(events).toEqual([]);
  });

  it("reports an unreachable server in plain words", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(api.get("/things")).rejects.toMatchObject({ status: 0, code: "network_error" });
  });

  it("falls back to a generic message for a non-JSON error", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } }));
    await expect(api.get("/things")).rejects.toMatchObject({ status: 502, code: "http_error", message: "Request failed (502)" });
  });

  it("returns undefined for 204", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    await expect(api.del("/things/1")).resolves.toBeUndefined();
  });
});

describe("401 handling", () => {
  it("tells the app the session ended on a 401 from a normal call", async () => {
    vi.stubGlobal("fetch", async () => json(401, errorBody("unauthorized")));
    await expect(api.get("/projects")).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual(["cf:unauthorized"]);
  });

  it("a 401 from GET /auth/me is left to the session provider, but PATCH /auth/me ends the session", async () => {
    vi.stubGlobal("fetch", async () => json(401, errorBody("unauthorized")));
    await expect(api.get("/auth/me")).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual([]);
    await expect(api.patch("/auth/me", { name: "x" })).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual(["cf:unauthorized"]);
  });

  it.each(["/auth/login", "/auth/register", "/auth/logout"])("does not treat a 401 from %s as an expired session", async (path) => {
    vi.stubGlobal("fetch", async () => json(401, errorBody("invalid_credentials")));
    await expect(api.post(path, {})).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual([]);
  });

  it("does not treat reauth_required as an expired session", async () => {
    vi.stubGlobal("fetch", async () => json(401, errorBody("reauth_required", "Sign in again")));
    const err = await api.post("/auth/delete-account", { confirm: "DELETE" }).catch((e: unknown) => e);
    expect(isReauthRequired(err)).toBe(true);
    expect(events).toEqual([]);
  });

  it("does not treat a failed provider sign-in as an expired session", async () => {
    vi.stubGlobal("fetch", async () => json(401, errorBody("invalid_provider_token")));
    await expect(api.post("/auth/google", { credential: "x" })).rejects.toMatchObject({ status: 401 });
    await expect(api.post("/something-else", {})).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual([]);
  });

  it("isReauthRequired only matches that exact answer", () => {
    expect(isReauthRequired(new ApiError(401, "reauth_required", "x"))).toBe(true);
    expect(isReauthRequired(new ApiError(401, "unauthorized", "x"))).toBe(false);
    expect(isReauthRequired(new ApiError(403, "reauth_required", "x"))).toBe(false);
    expect(isReauthRequired(new Error("reauth_required"))).toBe(false);
    expect(isReauthRequired(null)).toBe(false);
    expect(REAUTH_MESSAGE).toMatch(/Google or GitHub/);
  });

  it("errorMessage passes the server's words through", () => {
    expect(errorMessage(new ApiError(400, "x", "Hello"))).toBe("Hello");
    expect(errorMessage("boom")).toBe("Something went wrong");
  });
});

/** Minimal XMLHttpRequest stand-in: the test decides how the "server" answers. */
class FakeXhr {
  static last: FakeXhr | null = null;
  static reply: { status: number; text: string } = { status: 200, text: "{}" };
  withCredentials = false;
  upload: { onprogress: ((e: unknown) => void) | null } = { onprogress: null };
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  onload: (() => void) | null = null;
  status = 0;
  responseText = "";
  aborted = false;
  constructor() {
    FakeXhr.last = this;
  }
  open() {}
  send() {
    queueMicrotask(() => {
      if (this.aborted) return;
      this.status = FakeXhr.reply.status;
      this.responseText = FakeXhr.reply.text;
      this.onload?.();
    });
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

describe("api.upload", () => {
  beforeEach(() => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
  });

  it("resolves with the parsed body", async () => {
    FakeXhr.reply = { status: 201, text: JSON.stringify({ id: "a1" }) };
    await expect(api.upload("/things", new FormData())).resolves.toEqual({ id: "a1" });
  });

  it("dispatches the unauthorized event on a 401, like every other call", async () => {
    FakeXhr.reply = { status: 401, text: JSON.stringify(errorBody("unauthorized")) };
    await expect(api.upload("/things", new FormData())).rejects.toMatchObject({ status: 401 });
    expect(events).toEqual(["cf:unauthorized"]);
  });

  it("does not dispatch it for reauth_required", async () => {
    FakeXhr.reply = { status: 401, text: JSON.stringify(errorBody("reauth_required")) };
    await expect(api.upload("/things", new FormData())).rejects.toMatchObject({ code: "reauth_required" });
    expect(events).toEqual([]);
  });

  it("removes its abort listener once finished", async () => {
    FakeXhr.reply = { status: 200, text: "{}" };
    const ctl = new AbortController();
    const add = vi.spyOn(ctl.signal, "addEventListener");
    const remove = vi.spyOn(ctl.signal, "removeEventListener");
    await api.upload("/things", new FormData(), undefined, ctl.signal);
    expect(add).toHaveBeenCalledWith("abort", expect.any(Function), { once: true });
    expect(remove).toHaveBeenCalledWith("abort", add.mock.calls[0]![1]);
  });

  it("cancels the request when the signal aborts, and refuses to start when already aborted", async () => {
    FakeXhr.reply = { status: 200, text: "{}" };
    const ctl = new AbortController();
    const pending = api.upload("/things", new FormData(), undefined, ctl.signal);
    ctl.abort();
    await expect(pending).rejects.toMatchObject({ code: "aborted" });
    await expect(api.upload("/things", new FormData(), undefined, ctl.signal)).rejects.toMatchObject({ code: "aborted" });
  });
});
