/**
 * Request/response bookkeeping for a web worker that has already finished starting up.
 *
 * Every call gets an id and a promise. If the worker crashes (a WebAssembly out-of-memory is common with the larger speech models),
 * sends a reply the browser cannot read, or stops answering for too long, EVERY waiting call is rejected with a clear error and the
 * worker is shut down, so the task shows a failure the user can retry instead of sitting at the same percentage forever.
 */
export class WorkerCalls<R> {
  private nextId = 1;
  private readonly waiting = new Map<number, { resolve: (value: R) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> | null }>();
  private broken: Error | null = null;

  /** `what` names the worker in messages, e.g. "The speech worker". */
  constructor(
    private readonly worker: Worker,
    private readonly what: string,
  ) {
    worker.onerror = (e: ErrorEvent) => {
      e.preventDefault(); // handled here: do not also log it as an uncaught error
      this.fail(new Error(e.message ? `${what} crashed: ${e.message}` : `${what} crashed. Your device may be out of memory: close other tabs and try again.`));
    };
    worker.onmessageerror = () => this.fail(new Error(`${what} sent a reply this browser could not read. Try again.`));
  }

  /** The reason this worker can no longer be used, or null while it is healthy. */
  get failure(): Error | null {
    return this.broken;
  }

  /** Sends one request. `send` receives the call id and must post the message. A call that gets no answer within `timeoutMs` breaks the worker. */
  call(send: (id: number) => void, timeoutMs?: number): Promise<R> {
    if (this.broken) return Promise.reject(this.broken);
    const id = this.nextId++;
    return new Promise<R>((resolve, reject) => {
      const timer = timeoutMs ? setTimeout(() => this.fail(new Error(`${this.what} stopped responding. Try again.`)), timeoutMs) : null;
      this.waiting.set(id, { resolve, reject, timer });
      try {
        send(id);
      } catch (e) {
        this.settle(id)?.reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }

  /** Delivers an answer for call `id` (ignored if the call was already settled or cancelled). */
  resolve(id: number, value: R): void {
    this.settle(id)?.resolve(value);
  }

  /** Delivers a failure for call `id` only; the worker stays usable. */
  reject(id: number, error: Error): void {
    this.settle(id)?.reject(error);
  }

  /** Marks the worker unusable, rejects every waiting call with `error` and terminates it. The first failure wins. */
  fail(error: Error): void {
    if (this.broken) return;
    this.broken = error;
    this.drain(error);
    this.worker.terminate();
  }

  /** Normal shutdown (cancelled by the user or finished): waiting calls are rejected with "Cancelled" and the worker is terminated. */
  close(): void {
    this.broken ??= new Error("Cancelled");
    this.drain(new Error("Cancelled"));
    this.worker.terminate();
  }

  private settle(id: number) {
    const entry = this.waiting.get(id);
    if (!entry) return undefined;
    this.waiting.delete(id);
    if (entry.timer) clearTimeout(entry.timer);
    return entry;
  }

  private drain(error: Error): void {
    for (const id of [...this.waiting.keys()]) this.settle(id)?.reject(error);
  }
}
