import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assetTitle, isPlaceholderTitle } from "@/lib/import-link";
import { HELPER_POLL_MS, helperSetupView, shouldAutoImport, watchForHelper } from "./helper-setup";

const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const SHORT = "https://youtu.be/dQw4w9WgXcQ?t=30";
const OTHER = "https://www.youtube.com/watch?v=aaaaaaaaaaa";

describe("helperSetupView", () => {
  const base = { link: YT, canInstall: true, browserBlocked: false, helperOn: false, downloadedFor: null };

  it("offers the install box for a YouTube link when the helper is missing on a computer that can run it", () => {
    expect(helperSetupView(base)).toBe("install");
    expect(helperSetupView({ ...base, link: SHORT, downloadedFor: YT })).toBe("install");
  });

  it("shows nothing for an empty field, a Google Drive link or text that is not a link", () => {
    for (const link of ["", "hello", `https://drive.google.com/file/d/${"a".repeat(30)}/view`]) {
      expect(helperSetupView({ ...base, link })).toBe("none");
    }
  });

  it("waits for both checks before showing the box, so it never flashes up for someone who has the helper", () => {
    expect(helperSetupView({ ...base, helperOn: null })).toBe("checking");
    expect(helperSetupView({ ...base, browserBlocked: null })).toBe("checking");
  });

  it("says nothing when the helper was already there, and says it was found after a download here", () => {
    expect(helperSetupView({ ...base, helperOn: true })).toBe("none");
    expect(helperSetupView({ ...base, helperOn: true, downloadedFor: YT })).toBe("found");
    expect(helperSetupView({ ...base, helperOn: true, downloadedFor: OTHER })).toBe("none");
  });

  it("shows the plain note instead of the download on a phone, Mac or Linux computer", () => {
    expect(helperSetupView({ ...base, canInstall: false })).toBe("unsupported");
    expect(helperSetupView({ ...base, canInstall: false, helperOn: null, browserBlocked: null })).toBe("unsupported");
  });

  it("does not offer the download in a browser that could not use the helper", () => {
    expect(helperSetupView({ ...base, browserBlocked: true })).toBe("browser");
    expect(helperSetupView({ ...base, browserBlocked: true, helperOn: true })).toBe("browser");
  });
});

describe("shouldAutoImport", () => {
  const ok = { downloadedFor: YT, link: YT, open: true, projectId: "p1", busy: false, hasFile: false };

  it("continues for the same video, in an open dialog with a project", () => {
    expect(shouldAutoImport(ok)).toBe(true);
    expect(shouldAutoImport({ ...ok, link: SHORT })).toBe(true);
  });

  it.each([
    ["Download was never clicked", { downloadedFor: null }],
    ["the link changed", { link: OTHER }],
    ["the link was cleared", { link: "", downloadedFor: null }],
    ["the dialog was closed", { open: false }],
    ["no project is chosen", { projectId: "" }],
    ["something else is running", { busy: true }],
    ["a file has been chosen meanwhile", { hasFile: true }],
  ])("does not continue when %s", (_why, change) => {
    expect(shouldAutoImport({ ...ok, ...change })).toBe(false);
  });
});

describe("watchForHelper", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("asks every few seconds and stops for good once the helper answers", async () => {
    const check = vi.fn<() => Promise<boolean>>().mockResolvedValueOnce(false).mockResolvedValue(true);
    const found = vi.fn();
    watchForHelper(found, check);
    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS);
    expect(check).toHaveBeenCalledTimes(1);
    expect(found).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS);
    expect(found).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS * 5);
    expect(check).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never has two requests in flight, however slow an answer is", async () => {
    let answer: (ok: boolean) => void = () => undefined;
    const check = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const stop = watchForHelper(vi.fn(), check);
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS * 10);
    expect(check).toHaveBeenCalledTimes(1);
    answer(false);
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS);
    expect(check).toHaveBeenCalledTimes(2);
    stop();
  });

  it("leaves no timer behind when stopped, and ignores an answer that arrives afterwards", async () => {
    let answer: (ok: boolean) => void = () => undefined;
    const check = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const found = vi.fn();
    const stop = watchForHelper(found, check);
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS);
    stop();
    answer(true);
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS * 5);
    expect(found).not.toHaveBeenCalled();
    expect(check).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not ask at all when stopped before the first check", async () => {
    const check = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
    watchForHelper(vi.fn(), check)();
    await vi.advanceTimersByTimeAsync(HELPER_POLL_MS * 2);
    expect(check).not.toHaveBeenCalled();
  });
});

describe("assetTitle", () => {
  const failed = { title: "Importing from YouTube…", status: "failed", pipeline_state: { import: { status: "failed" } } };

  it("says the import failed instead of leaving the placeholder name", () => {
    expect(assetTitle(failed)).toBe("Import from YouTube failed");
    expect(assetTitle({ ...failed, title: "Importing from Google Drive…" })).toBe("Import from Google Drive failed");
  });

  it("leaves a running import, a later processing failure and a name the person chose alone", () => {
    expect(assetTitle({ ...failed, status: "importing", pipeline_state: { import: { status: "running" } } })).toBe(failed.title);
    expect(assetTitle({ ...failed, pipeline_state: { import: { status: "done" } } })).toBe(failed.title);
    expect(assetTitle({ ...failed, title: "My talk" })).toBe("My talk");
    expect(isPlaceholderTitle("My talk")).toBe(false);
  });
});
