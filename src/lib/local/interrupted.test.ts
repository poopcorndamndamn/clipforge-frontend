import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type LocalJob, holdJob, notedJobs, reportInterrupted } from "./interrupted";

const store = new Map<string, string>();
let held: { name: string; mode: string }[] = [];

beforeEach(() => {
  store.clear();
  held = [];
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal("navigator", {
    locks: {
      request: async (name: string, options: { mode: string }, run: () => Promise<void>) => {
        const lock = { name, mode: options.mode };
        held.push(lock);
        await run();
        held.splice(held.indexOf(lock), 1);
      },
      query: async () => ({ held: [...held] }),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const job: LocalJob = { kind: "analyze", id: "a1", userId: "u1" };
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("interrupted on-device jobs", () => {
  it("leaves a job alone while its tab holds it", async () => {
    await holdJob(job);
    const report = vi.fn(async () => undefined);
    expect(await reportInterrupted("u1", report)).toBe(0);
    expect(report).not.toHaveBeenCalled();
    expect(notedJobs()).toEqual([job]);
  });

  it("reports a job whose tab went away, once", async () => {
    await holdJob(job);
    held = []; // the browser releases a closed tab's locks
    const report = vi.fn(async () => undefined);
    expect(await reportInterrupted("u1", report)).toBe(1);
    expect(report).toHaveBeenCalledWith(job);
    expect(await reportInterrupted("u1", report)).toBe(0);
    expect(notedJobs()).toEqual([]);
  });

  it("holds a shared lock, so a second tab working on the same video never waits for the first", async () => {
    await holdJob(job);
    await holdJob(job);
    expect(held.map((l) => l.mode)).toEqual(["shared", "shared"]);
  });

  it("forgets a job that ended and was told to the server", async () => {
    (await holdJob(job))(true);
    await settle();
    expect(notedJobs()).toEqual([]);
  });

  it("keeps a job whose end could not be told, and retries until it can", async () => {
    (await holdJob(job))(false);
    await settle();
    const offline = vi.fn(async () => Promise.reject(new Error("offline")));
    expect(await reportInterrupted("u1", offline)).toBe(0);
    expect(notedJobs()).toEqual([job]);
    expect(await reportInterrupted("u1", async () => undefined)).toBe(1);
  });

  it("never reports another user's job", async () => {
    (await holdJob(job))(false);
    await settle();
    expect(await reportInterrupted("u2", async () => undefined)).toBe(0);
    expect(notedJobs()).toEqual([job]);
  });

  it("notes nothing in a browser without Web Locks, which could not tell a running job from a dead one", async () => {
    vi.stubGlobal("navigator", {});
    (await holdJob(job))(false);
    expect(notedJobs()).toEqual([]);
  });
});
