/**
 * The rules for offering the download helper next to a YouTube link: what to show, when to keep looking for the helper, and
 * when an import may continue by itself. Plain functions, so the rules can be tested without a browser.
 */
import { canonicalYoutubeUrl } from "@/lib/import-link";
import { helperAvailable } from "./helper";

export type HelperSetupView =
  /** Not a YouTube link, or the helper was there all along. */
  | "none"
  | "checking"
  | "install"
  /** The helper appeared after Download was clicked for this link. */
  | "found"
  /** A phone, tablet, Mac or Linux computer: the helper cannot run there. */
  | "unsupported"
  /** A Windows browser that cannot process video on the device, so the helper would not help in it. */
  | "browser";

export function helperSetupView(s: {
  link: string;
  canInstall: boolean;
  /** null while this browser's abilities are still being read. */
  browserBlocked: boolean | null;
  /** null while the first check is running. */
  helperOn: boolean | null;
  /** The plain video link that was in the field when Download was clicked, or null. */
  downloadedFor: string | null;
}): HelperSetupView {
  const url = canonicalYoutubeUrl(s.link);
  if (!url) return "none";
  if (!s.canInstall) return s.helperOn && s.browserBlocked === false ? "none" : "unsupported";
  if (s.browserBlocked === null) return "checking";
  if (s.browserBlocked) return "browser";
  if (s.helperOn === null) return "checking";
  if (s.helperOn) return s.downloadedFor === url ? "found" : "none";
  return "install";
}

/**
 * Whether an import may start on its own once the helper is found: only for the same video the person clicked Download for,
 * while the dialog is still open, with a project chosen, and without throwing away other work in the dialog.
 */
export function shouldAutoImport(s: { downloadedFor: string | null; link: string; open: boolean; projectId: string; busy: boolean; hasFile: boolean }): boolean {
  return s.open && !s.busy && !s.hasFile && !!s.projectId && s.downloadedFor !== null && canonicalYoutubeUrl(s.link) === s.downloadedFor;
}

export const HELPER_POLL_MS = 3000;

/**
 * Looks for the helper every few seconds until it answers or the returned function is called. The next check is only planned
 * after the previous one has answered, so requests never pile up, and an answer that arrives after stopping is ignored.
 */
export function watchForHelper(onFound: () => void, check: () => Promise<boolean> = () => helperAvailable({ fresh: true })): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const plan = () => {
    timer = setTimeout(() => void ask(), HELPER_POLL_MS);
  };
  const ask = async () => {
    const found = await check();
    if (stopped) return;
    if (!found) return plan();
    stopped = true;
    onFound();
  };
  plan();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
