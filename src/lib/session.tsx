"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiError, errorMessage } from "./api";
import type { Me, WorkspaceContext, Role, User, Workspace } from "./types";

type SessionValue = {
  user: User;
  workspaces: { workspace: Workspace; role: Role }[];
  workspace: Workspace;
  wid: string;
  role: Role;
  permissions: string[];
  can: (permission: string) => boolean;
  switchWorkspace: (id: string) => void;
  logout: () => Promise<void>;
};

const Ctx = createContext<SessionValue | null>(null);
const LS_KEY = "cf:workspace";

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}

export function SessionProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [stored, setStored] = useState<string | null>(null);

  useEffect(() => {
    try {
      setStored(localStorage.getItem(LS_KEY));
    } catch {
      /* storage unavailable: fall back to first workspace */
    }
  }, []);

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

  const memberships = me.data?.memberships;
  const wid = useMemo(() => {
    if (!memberships?.length) return null;
    return memberships.find((m) => m.workspace.id === stored)?.workspace.id ?? memberships[0]!.workspace.id;
  }, [memberships, stored]);

  const wsCtx = useQuery({
    queryKey: ["ws", wid, "context"],
    queryFn: () => api.get<WorkspaceContext>(`/workspaces/${wid}`),
    enabled: !!wid,
    staleTime: 30_000,
  });

  const switchWorkspace = useCallback(
    (id: string) => {
      setStored(id);
      try {
        localStorage.setItem(LS_KEY, id);
      } catch {
        /* ignore */
      }
      router.push("/dashboard");
    },
    [router],
  );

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
  if (!me.data || !wid || !wsCtx.data || !memberships) return <>{fallback}</>;

  const value: SessionValue = {
    user: me.data.user,
    workspaces: memberships,
    workspace: wsCtx.data.workspace,
    wid,
    role: wsCtx.data.role,
    permissions: wsCtx.data.permissions,
    can: (p) => wsCtx.data.permissions.includes(p),
    switchWorkspace,
    logout,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Workspace-scoped query: keys are namespaced by workspace id so switching workspaces never leaks data. */
export function useWsQuery<T>(
  key: (string | number | boolean | null | undefined)[],
  path: string | null,
  options?: Omit<UseQueryOptions<T, ApiError, T, QueryKey>, "queryKey" | "queryFn">,
) {
  const { wid } = useSession();
  return useQuery<T, ApiError, T, QueryKey>({
    queryKey: ["ws", wid, ...key],
    queryFn: () => api.get<T>(`/workspaces/${wid}${path}`),
    enabled: path !== null,
    ...options,
  });
}

export function wsUrl(wid: string, path: string) {
  return `/api/workspaces/${wid}${path}`;
}

type MutationOpts<TOut> = {
  invalidate?: (string | number)[][];
  success?: string | ((out: TOut) => string);
  onSuccess?: (out: TOut) => void;
  silentError?: boolean;
};

/** Workspace-scoped mutation with automatic invalidation + toasts. */
export function useWsMutation<TIn = void, TOut = unknown>(fn: (wid: string, input: TIn) => Promise<TOut>, opts: MutationOpts<TOut> = {}) {
  const { wid } = useSession();
  const qc = useQueryClient();
  return useMutation<TOut, ApiError, TIn>({
    mutationFn: (input) => fn(wid, input),
    onSuccess: (out) => {
      for (const k of opts.invalidate ?? []) qc.invalidateQueries({ queryKey: ["ws", wid, ...k] });
      if (!opts.invalidate) qc.invalidateQueries({ queryKey: ["ws", wid] });
      if (opts.success) toast.success(typeof opts.success === "function" ? opts.success(out) : opts.success);
      opts.onSuccess?.(out);
    },
    onError: (e) => {
      if (!opts.silentError) toast.error(errorMessage(e));
    },
  });
}
