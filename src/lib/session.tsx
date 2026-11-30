"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiError, errorMessage } from "./api";
import type { Me, User } from "./types";

type SessionValue = {
  user: User;
  logout: () => Promise<void>;
};

const Ctx = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

export function SessionProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/auth/me"), retry: false, staleTime: 60_000 });

  useEffect(() => {
    const onUnauth = () => {
      qc.clear();
      router.replace("/login");
    };
    window.addEventListener("cf:unauthorized", onUnauth);
    return () => window.removeEventListener("cf:unauthorized", onUnauth);
  }, [qc, router]);

  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) router.replace("/login");
  }, [me.error, router]);

  const logout = useCallback(async () => {
    await api.post("/auth/logout").catch(() => undefined);
    qc.clear();
    router.replace("/login");
  }, [qc, router]);

  if (me.isError && !(me.error instanceof ApiError && me.error.status === 401)) {
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <h1 className="text-lg font-semibold">Can&apos;t reach CLIPFORGE</h1>
          <p className="text-muted">{errorMessage(me.error)}</p>
          <button className="h-9 rounded-lg border border-border bg-surface-2 px-4 hover:bg-surface-3" onClick={() => me.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!me.data) return <>{fallback}</>;

  return <Ctx.Provider value={{ user: me.data.user, logout }}>{children}</Ctx.Provider>;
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
