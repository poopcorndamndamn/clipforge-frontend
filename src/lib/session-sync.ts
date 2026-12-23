/**
 * Tells the other open tabs of this site when someone signs out or signs in, so a tab never keeps showing (or acting as) a
 * previous account. BroadcastChannel is used where it exists; otherwise a localStorage write, which browsers deliver to every
 * other tab as a "storage" event.
 */
export type SessionSignal = { type: "logout" } | { type: "login"; userId: string };

/** Fired on `window` in THIS tab when the session ends (sign-out here, or sign-out/sign-in as someone else in another tab). Running on-device work listens and stops. */
export const SESSION_ENDED_EVENT = "cf:session-ended";

const CHANNEL = "hilitr-session";
const STORAGE_KEY = "cf:session-signal";

/** Identifies this tab so it can ignore its own messages. */
const TAB_ID = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);

type Envelope = { tab: string; signal: SessionSignal; at: number };

function parseEnvelope(raw: unknown): Envelope | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { tab, signal, at } = raw as Record<string, unknown>;
  if (typeof tab !== "string" || typeof at !== "number" || typeof signal !== "object" || signal === null) return null;
  const { type, userId } = signal as Record<string, unknown>;
  if (type === "logout") return { tab, at, signal: { type: "logout" } };
  if (type === "login" && typeof userId === "string" && userId !== "") return { tab, at, signal: { type: "login", userId } };
  return null;
}

/** Sends a signal to every other tab. Never throws: a browser without either mechanism simply has no cross-tab sync. */
export function postSessionSignal(signal: SessionSignal): void {
  const envelope: Envelope = { tab: TAB_ID, signal, at: Date.now() };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL);
      ch.postMessage(envelope);
      ch.close();
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.warn("Could not tell the other tabs about the session change:", e);
  }
}

/** Calls `onSignal` for every signal sent by another tab. Returns the function that stops listening. */
export function listenSessionSignals(onSignal: (signal: SessionSignal) => void): () => void {
  const deliver = (raw: unknown) => {
    const env = parseEnvelope(raw);
    if (env && env.tab !== TAB_ID) onSignal(env.signal);
  };
  if (typeof BroadcastChannel !== "undefined") {
    const ch = new BroadcastChannel(CHANNEL);
    ch.onmessage = (e: MessageEvent) => deliver(e.data);
    return () => ch.close();
  }
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      deliver(JSON.parse(e.newValue));
    } catch (err) {
      console.warn("Ignored an unreadable session signal:", err);
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
