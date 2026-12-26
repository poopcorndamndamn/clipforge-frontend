import { useEffect, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "error";

export type AutosaveConfig<P extends object> = {
  /** Quiet time after the last edit before it is sent. */
  delay?: number;
  /** Saves one patch for one item. Rejects when the server did not take it. */
  send: (id: string, patch: Partial<P>) => Promise<void>;
  /** Used while the page is closing: must be a fire-and-forget request that survives the page (fetch with keepalive). */
  sendOnExit: (id: string, patch: Partial<P>) => void;
  onState?: (state: SaveState) => void;
  onFailure?: (id: string, error: unknown) => void;
};

/**
 * Debounced autosave that never loses an edit quietly.
 * Edits are kept per item id (so a patch for clip A can never be merged into clip B), sent one request at a time in order,
 * and a failed patch stays queued and keeps the state at "error" until a later send of it succeeds.
 */
export class AutosaveQueue<P extends object> {
  private readonly pending = new Map<string, Partial<P>>();
  private readonly failed = new Set<string>();
  /** Patches being sent right now. A request started while the tab was hidden may be cut off by the close, so the exit path sends these again. */
  private readonly sending = new Map<string, Partial<P>>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private inflight = 0;
  private state: SaveState = "idle";
  private quiet = false;

  constructor(private cfg: AutosaveConfig<P>) {}

  /** Swaps in the latest callbacks (they close over fresh React state) without touching what is queued. */
  configure(next: Omit<AutosaveConfig<P>, "onState">): void {
    this.cfg = { ...next, onState: this.cfg.onState };
  }

  /** True while an edit is waiting, being sent, or failed to send: the page must not be left silently. */
  get hasUnsaved(): boolean {
    return this.pending.size > 0 || this.inflight > 0;
  }

  /** Once the page that shows the failure is gone, a failed last flush must not toast about edits "kept here". */
  setQuiet(quiet: boolean): void {
    this.quiet = quiet;
  }

  get current(): SaveState {
    return this.state;
  }

  /** Everything for one item that the server has not confirmed yet: what is being sent now and what is waiting. */
  unsaved(id: string): Partial<P> {
    return { ...this.sending.get(id), ...this.pending.get(id) };
  }

  /** Records an edit and schedules the save. */
  update(id: string, patch: Partial<P>): void {
    this.pending.set(id, { ...this.pending.get(id), ...patch });
    this.setState("saving");
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.cfg.delay ?? 600);
  }

  /** Sends everything that is waiting (and retries what failed). Resolves true when nothing is left unsaved. */
  flush(): Promise<boolean> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const run = this.chain.then(() => this.drain());
    this.chain = run;
    return run;
  }

  /**
   * Page is closing: hand every patch that is waiting, or already on its way, to the keepalive sender (re-sending a patch is harmless:
   * it sets the same values). Nothing can be reported after this, so the state goes back to idle.
   */
  flushOnExit(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const ids = new Set([...this.sending.keys(), ...this.pending.keys()]);
    for (const id of ids) this.cfg.sendOnExit(id, { ...this.sending.get(id), ...this.pending.get(id) } as Partial<P>);
    this.pending.clear();
    this.sending.clear();
    this.failed.clear();
    this.setState("idle");
  }

  private async drain(): Promise<boolean> {
    let sent = false;
    for (const [id, patch] of Array.from(this.pending)) {
      this.pending.delete(id);
      this.sending.set(id, patch);
      this.inflight += 1;
      this.setState("saving");
      try {
        await this.cfg.send(id, patch);
        this.failed.delete(id);
        sent = true;
      } catch (error) {
        // Keep the edit, with anything typed since winning over the failed values.
        this.pending.set(id, { ...patch, ...this.pending.get(id) });
        this.failed.add(id);
        if (!this.quiet) this.cfg.onFailure?.(id, error);
      } finally {
        this.sending.delete(id);
        this.inflight -= 1;
      }
    }
    if (this.failed.size > 0) this.setState("error");
    else if (this.pending.size > 0) this.setState("saving");
    else if (sent) this.setState("saved");
    return this.failed.size === 0;
  }

  private setState(next: SaveState): void {
    if (this.state === next) return;
    this.state = next;
    this.cfg.onState?.(next);
  }
}

/**
 * React wrapper: one queue per mounted page. Flushes when the page is hidden, sends with keepalive when it is closing,
 * flushes again on unmount (route change), and asks the browser to confirm a close while something is not saved.
 */
export function useAutosave<P extends object>(cfg: Omit<AutosaveConfig<P>, "onState">) {
  const [state, setState] = useState<SaveState>("idle");
  const [queue] = useState(() => new AutosaveQueue<P>({ ...cfg, onState: setState }));
  useEffect(() => {
    queue.configure(cfg);
  });
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void queue.flush();
    };
    const onPageHide = () => queue.flushOnExit();
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!queue.hasUnsaved) return;
      e.preventDefault();
      e.returnValue = "";
    };
    queue.setQuiet(false);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      queue.setQuiet(true);
      void queue.flush(); // route change: the page is alive, so use the normal sender and report a failure
    };
  }, [queue]);

  return { queue, state };
}
