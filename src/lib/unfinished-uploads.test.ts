import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./api";
import { unfinishedUploads } from "./upload";

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    get length() {
      return store.size;
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("unfinishedUploads", () => {
  it("lists this user's part-way uploads and forgets the ones the server no longer has", async () => {
    store.set("cf:upload:u1:p1:show: part 2.mp4:100:5", "live");
    store.set("cf:upload:u1:p1:old.mp4:100:5", "gone");
    store.set("cf:upload:u1:p1:offline.mp4:100:5", "offline");
    store.set("cf:upload:u2:p9:theirs.mp4:100:5", "theirs");
    vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path === "/uploads/live") return { id: "live", status: "uploading", received_bytes: 40, size_bytes: 100, chunk_size: 5 } as never;
      if (path === "/uploads/gone") throw new ApiError(404, "not_found", "Not found");
      throw new ApiError(0, "network_error", "Connection lost");
    });
    expect(await unfinishedUploads("u1")).toEqual([{ projectId: "p1", filename: "show: part 2.mp4", received: 40, total: 100 }]);
    expect([...store.values()].sort()).toEqual(["live", "offline", "theirs"]);
  });
});
