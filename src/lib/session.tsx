"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiError, errorMessage } from "./api";
import { WIPE_FAILED_MESSAGE, clearDeviceData, endSession, type LogoutResult } from "./logout";
import { SESSION_ENDED_EVENT, listenSessionSignals } from "./session-sync";
import type { Me, User } from "./types";

/** How long the signed-in user is trusted before a return to the tab checks the server again. */
export const SESSION_RECHECK_MS = 5 * 60_000;

type SessionValue = {
  user: User;
  /**
   * Signs out. Resolves with `{ ok: false, message }` when the server could not be told (the user is then still signed in and has
   * already been shown that message); on success the user is sent to /login.
   */
  logout: () => Promise<LogoutResult>;
};

const Ctx = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

/** Removes the kept videos after the session ended on its own, and says so if the browser would not let go of them. */
function wipeDevice(): void {
  clearDeviceData().catch((e: unknown) => {
    console.warn("Could not remove the kept videos:", e);
    toast.warning(WIPE_FAILED_MESSAGE, { duration: 15_000 });
  });
}

export function SessionProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  // Coming back to the tab re-checks the session once it is older than five minutes (a fresher answer is reused).
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: SESSION_RECHECK_MS, refetchOnWindowFocus: true });

  // The server said the session is gone (expired or ended elsewhere): same cleanup as a confirmed sign-out, so kept videos do not
  // stay in this browser for whoever uses it next.
  useEffect(() => {
    const onUnauth = () => {
      qc.clear();
      wipeDevice();
      router.replace("/login");
    };
    window.addEventListener("cf:unauthorized", onUnauth);
    return () => window.removeEventListener("cf:unauthorized", onUnauth);
  }, [qc, router]);

  // A 401 that is still cached from an earlier visit (the site header asks too) must not bounce a user who has just signed in:
  // wait for the fresh answer.
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401 && !me.isFetching) {
      wipeDevice();
      router.replace("/login");
    }
  }, [me.error, me.isFetching, router]);

  // Other tabs: a sign-out there ends this session too; a sign-in there may have switched the account.
  useEffect(
    () =>
      listenSessionSignals((signal) => {
        if (signal.type === "logout") {
          window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
          qc.clear();
          router.replace("/login");
        } else {
          void qc.invalidateQueries({ queryKey: ["me"] });
        }
      }),
    [qc, router],
  );

  // The cookie is shared by every tab, so if the account behind it changes this tab must not keep acting as the old one.
  const knownUserId = useRef<string | null>(null);
  const userId = me.data?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    if (knownUserId.current !== null && knownUserId.current !== userId) {
      // Stop this tab's jobs and reload as the new user. The kept videos are NOT wiped here: they are shared by every tab, the
      // sign-out that preceded this switch already removed the old user's, and the new user's tab may be keeping its own now.
      window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
      qc.clear();
      window.location.reload();
      return;
    }
    knownUserId.current = userId;
  }, [userId, qc]);

  const logout = useCallback(
    async function signOut(): Promise<LogoutResult> {
      const result = await endSession();
      if (result.ok) {
        if (result.warning) toast.warning(result.warning, { duration: 15_000 });
        qc.clear();
        router.replace("/login");
      } else {
        toast.error(result.message, { id: "sign-out-failed", duration: 15_000, action: { label: "Try again", onClick: () => void signOut() } });
      }
      return result;
    },
    [qc, router],
  );

  // One stable object per user, so a refetch that returns the same user does not re-render every useSession() consumer.
  const user = me.data?.user;
  const value = useMemo(() => (user ? { user, logout } : null), [user, logout]);

  const view = sessionView({ hasData: !!me.data, isError: me.isError, error: me.error });
  if (view === "unreachable") {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="text-lg font-semibold">Can&apos;t reach Hilitr</h1>
          <p className="text-muted">{errorMessage(me.error)}</p>
          <button className="h-9 rounded-lg border border-border bg-surface-2 px-4 hover:bg-surface-3" onClick={() => me.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (view === "loading" || !value) return <>{fallback}</>;

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * What the session gate shows. The "can't reach" screen replaces the whole app, so it is only for a first load that failed. A
 * failed re-check on window focus (Wi-Fi not back yet, a 502 during a deploy) keeps the cached user and the running app: tearing
 * it down would abort on-device jobs and lose unsaved edits.
 */
export function sessionView(me: { hasData: boolean; isError: boolean; error: unknown }): "app" | "loading" | "unreachable" {
  if (me.hasData) return "app";
  if (me.isError && !(me.error instanceof ApiError && me.error.status === 401)) return "unreachable";
  return "loading";
}

/** Query for the signed-in user's data. Keys are namespaced by user id so a different account never sees cached data. */
export function useApiQuery<T>(
  key: (string | number | boolean | null | undefined)[],
  path: string | null,
  options?: Omit<UseQueryOptions<T, ApiError, T, QueryKey>, "queryKey" | "queryFn">,
) {
  const { user } = useSession();
  return useQuery<T, ApiError, T, QueryKey>({
    queryKey: ["u", user.id, ...key],
    queryFn: () => api.get<T>(path as string),
    enabled: path !== null,
    ...options,
  });
}

type MutationOpts<TOut> = {
  invalidate?: (string | number)[][];
  success?: string | ((out: TOut) => string);
  onSuccess?: (out: TOut) => void;
  silentError?: boolean;
};

/** Mutation with automatic cache invalidation + toasts. Invalidates everything for this user unless told which keys. */
export function useApiMutation<TIn = void, TOut = unknown>(fn: (input: TIn) => Promise<TOut>, opts: MutationOpts<TOut> = {}) {
  const { user } = useSession();
  const qc = useQueryClient();
  return useMutation<TOut, ApiError, TIn>({
    mutationFn: fn,
    onSuccess: (out) => {
      for (const k of opts.invalidate ?? []) qc.invalidateQueries({ queryKey: ["u", user.id, ...k] });
      if (!opts.invalidate) qc.invalidateQueries({ queryKey: ["u", user.id] });
      if (opts.success) toast.success(typeof opts.success === "function" ? opts.success(out) : opts.success);
      opts.onSuccess?.(out);
    },
    onError: (e) => {
      if (!opts.silentError) toast.error(errorMessage(e));
    },
  });
}
