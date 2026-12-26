/**
 * On-device jobs die with their tab: a reload, a closed tab or a crash leaves the server saying "processing" or "rendering" for a
 * job nobody is running. Each running job is therefore noted in this browser and guarded by a Web Lock, which the browser releases
 * by itself when the tab goes away. The next visit reports every noted job whose lock nobody holds.
 *
 * A job also stays noted when its end could not be told to the server (the connection was lost), so it is reported later.
 */

export interface LocalJob {
  kind: "analyze" | "render";
  /** The asset id for an analysis, the export id for a render. */
  id: string;
  userId: string;
}

/** Short enough to read in the processing panel. A render may have saved its file before the server heard of it. */
export const interruptedMessage = (kind: LocalJob["kind"]) => (kind === "analyze" ? "Interrupted. Run it again." : "Interrupted. Check your downloads or run it again.");

const KEY = "cf:local-jobs";
const lockName = (j: LocalJob) => `cf-job:${j.kind}:${j.id}`;
const same = (a: LocalJob, b: LocalJob) => a.kind === b.kind && a.id === b.id;

export function notedJobs(): LocalJob[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((j): j is LocalJob => !!j && typeof j.id === "string" && typeof j.userId === "string" && (j.kind === "analyze" || j.kind === "render")) : [];
  } catch {
    return [];
  }
}

function write(list: LocalJob[]): void {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    return; // storage unavailable: an interrupted job is then only caught by the server's own time limit
  }
}

export const forgetJob = (job: LocalJob) => write(notedJobs().filter((j) => !same(j, job)));

/** The lock manager, or null in a browser without one: there we cannot tell whether another tab is still working, so nothing is noted. */
const locks = (): LockManager | null => (typeof navigator !== "undefined" && navigator.locks ? navigator.locks : null);

/**
 * Notes a job that is starting. Call the returned function once when it ends: `settled` says whether the server was told how.
 */
export async function holdJob(job: LocalJob): Promise<(settled: boolean) => void> {
  const manager = locks();
  if (!manager) return () => undefined;
  let release: () => void = () => undefined;
  await new Promise<void>((held) => {
    // Shared: the same video may be worked on in two tabs, and neither may wait for the other. The job counts as running while
    // any tab holds the lock.
    void manager
      .request(lockName(job), { mode: "shared" }, () => {
        held();
        return new Promise<void>((done) => (release = done));
      })
      .catch(() => held()); // a browser that refuses the lock must not stop the job itself
  });
  write([...notedJobs().filter((j) => !same(j, job)), job]);
  return (settled) => {
    if (settled) forgetJob(job);
    release();
  };
}

/**
 * Reports this user's noted jobs that no tab is running. `report` must resolve when the server knows (or no longer has the thing),
 * and throw to keep the note for the next try. Returns how many were reported.
 */
export async function reportInterrupted(userId: string, report: (job: LocalJob) => Promise<unknown>): Promise<number> {
  const manager = locks();
  const mine = notedJobs().filter((j) => j.userId === userId);
  if (!manager || !mine.length) return 0;
  const held = new Set(((await manager.query()).held ?? []).map((l) => l.name));
  let reported = 0;
  for (const job of mine) {
    if (held.has(lockName(job))) continue;
    try {
      await report(job);
      forgetJob(job);
      reported++;
    } catch {
      continue; // offline or a server hiccup: stays noted
    }
  }
  return reported;
}
