import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutosaveQueue, type SaveState } from "./autosave";

type P = { title: string; start: number; end: number };

function setup(send: (id: string, patch: Partial<P>) => Promise<void> = async () => undefined) {
  const states: SaveState[] = [];
  const sendSpy = vi.fn(send);
  const exitSpy = vi.fn();
  const failures: string[] = [];
  const queue = new AutosaveQueue<P>({
    send: sendSpy,
    sendOnExit: exitSpy,
    onState: (s) => states.push(s),
    onFailure: (id) => failures.push(id),
  });
  return { queue, sendSpy, exitSpy, states, failures };
}

describe("AutosaveQueue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a quiet moment and sends the merged edits once", async () => {
    const { queue, sendSpy } = setup();
    queue.update("a", { title: "x" });
    queue.update("a", { start: 3 });
    expect(sendSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith("a", { title: "x", start: 3 });
    expect(queue.current).toBe("saved");
    expect(queue.hasUnsaved).toBe(false);
  });

  it("never merges an edit for one clip into another", async () => {
    const { queue, sendSpy } = setup();
    queue.update("a", { start: 1 });
    queue.update("b", { end: 9 });
    await vi.advanceTimersByTimeAsync(600);
    expect(sendSpy).toHaveBeenCalledWith("a", { start: 1 });
    expect(sendSpy).toHaveBeenCalledWith("b", { end: 9 });
  });

  it("flush sends at once, without waiting for the timer", async () => {
    const { queue, sendSpy } = setup();
    queue.update("a", { title: "now" });
    await expect(queue.flush()).resolves.toBe(true);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed edit, stays in the error state, and retries it on the next flush", async () => {
    let fail = true;
    const { queue, sendSpy, failures } = setup(async () => {
      if (fail) throw new Error("offline");
    });
    queue.update("a", { title: "kept" });
    await expect(queue.flush()).resolves.toBe(false);
    expect(queue.current).toBe("error");
    expect(queue.hasUnsaved).toBe(true);
    expect(failures).toEqual(["a"]);

    fail = false;
    await expect(queue.flush()).resolves.toBe(true);
    expect(sendSpy).toHaveBeenLastCalledWith("a", { title: "kept" });
    expect(queue.current).toBe("saved");
    expect(queue.hasUnsaved).toBe(false);
  });

  it("lets what was typed after a failure win over the failed values", async () => {
    let fail = true;
    const { queue, sendSpy } = setup(async () => {
      if (fail) throw new Error("offline");
    });
    queue.update("a", { title: "old", start: 2 });
    await queue.flush();
    queue.update("a", { title: "new" });
    fail = false;
    await queue.flush();
    expect(sendSpy).toHaveBeenLastCalledWith("a", { title: "new", start: 2 });
  });

  it("is unsaved while a request is in flight and sends requests one after another", async () => {
    const order: string[] = [];
    let release: () => void = () => undefined;
    const { queue } = setup(
      (_id, patch) =>
        new Promise<void>((resolve) => {
          order.push(`start:${patch.title}`);
          release = () => {
            order.push(`end:${patch.title}`);
            resolve();
          };
        }),
    );
    queue.update("a", { title: "one" });
    const first = queue.flush();
    await Promise.resolve();
    expect(queue.hasUnsaved).toBe(true);
    queue.update("a", { title: "two" });
    const second = queue.flush();
    await Promise.resolve();
    expect(order).toEqual(["start:one"]);
    release();
    await first;
    await vi.advanceTimersByTimeAsync(0);
    release();
    await second;
    expect(order).toEqual(["start:one", "end:one", "start:two", "end:two"]);
  });

  it("hands waiting edits to the keepalive sender when the page closes", () => {
    const { queue, sendSpy, exitSpy } = setup();
    queue.update("a", { title: "last words" });
    queue.flushOnExit();
    expect(exitSpy).toHaveBeenCalledWith("a", { title: "last words" });
    expect(sendSpy).not.toHaveBeenCalled();
    expect(queue.hasUnsaved).toBe(false);
  });

  it("sends nothing on exit when nothing changed", () => {
    const { queue, exitSpy } = setup();
    queue.flushOnExit();
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it("reports true and stays idle when there is nothing to flush", async () => {
    const { queue, sendSpy } = setup();
    await expect(queue.flush()).resolves.toBe(true);
    expect(sendSpy).not.toHaveBeenCalled();
    expect(queue.current).toBe("idle");
  });
});
