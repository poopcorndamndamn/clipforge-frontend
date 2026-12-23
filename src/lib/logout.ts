import { api, ApiError } from "./api";
import { forgetAllLocalSources } from "./local/source";
import { SESSION_ENDED_EVENT, postSessionSignal } from "./session-sync";
import { clearRememberedUploads } from "./upload";

/** `ok` with a `warning` means the session ended but the videos kept in this browser could not be removed. */
export type LogoutResult = { ok: true; warning?: string } | { ok: false; message: string };

export const WIPE_FAILED_MESSAGE = "You are signed out, but this browser could not remove the videos it kept. Clear this site's data in the browser settings if the computer is shared.";

export const LOGOUT_FAILED_MESSAGE = "Could not sign you out: the server did not answer, so your sign-in is still active. Nothing on this device was removed. Try again.";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Asks the server to end the session, trying a second time after a short pause. A 401 means it is already ended, which counts as success. */
async function postLogout(retryDelayMs: number): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await api.post("/auth/logout");
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return true;
      if (attempt === 0) await wait(retryDelayMs);
    }
  }
  return false;
}

/** Removes everything this browser kept for the account: on-device jobs stop, kept videos and remembered upload ids are deleted. */
export async function clearDeviceData(): Promise<void> {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  clearRememberedUploads();
  await forgetAllLocalSources();
}

/**
 * Signs out. The result is only `ok` when the server confirmed the session is gone (2xx or 401). Only then is the device cleaned
 * up (jobs stopped, kept videos and upload ids deleted) and other tabs told. On failure nothing is touched: the user is still
 * signed in, so their running jobs and kept videos must survive a flaky connection.
 */
export async function endSession(opts: { retryDelayMs?: number } = {}): Promise<LogoutResult> {
  const confirmed = await postLogout(opts.retryDelayMs ?? 700);
  if (!confirmed) return { ok: false, message: LOGOUT_FAILED_MESSAGE };
  let warning: string | undefined;
  try {
    await clearDeviceData();
  } catch (e) {
    console.warn("Could not remove the kept videos:", e);
    warning = WIPE_FAILED_MESSAGE;
  }
  postSessionSignal({ type: "logout" });
  return warning ? { ok: true, warning } : { ok: true };
}
