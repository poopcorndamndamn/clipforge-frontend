"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { safeNext } from "@/lib/safe-next";
import { postSessionSignal } from "@/lib/session-sync";
import type { Me } from "@/lib/types";

type Providers = { google_client_id: string | null; github: boolean };

type GoogleId = {
  initialize: (config: { client_id: string; callback: (response: { credential?: string }) => void; ux_mode: "popup"; auto_select: boolean; cancel_on_tap_outside: boolean }) => void;
  renderButton: (parent: HTMLElement, options: { type: "standard"; theme: "outline" | "filled_black"; size: "large"; text: "continue_with"; shape: "rectangular"; width: number; logo_alignment: "left" }) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";

function loadGoogleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT}"]`);
    const script = existing ?? Object.assign(document.createElement("script"), { src: GOOGLE_SCRIPT, async: true, defer: true });
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Google sign-in could not be loaded")), { once: true });
    if (!existing) document.head.appendChild(script);
  });
}

function GoogleButton({ clientId, next, onError, onSuccess }: { clientId: string; next: string; onError: (message: string) => void; onSuccess?: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const qc = useQueryClient();
  // Keep the latest handlers in refs so a parent re-render (every keystroke in a form) never re-initializes the Google button.
  const onErrorRef = useRef(onError);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onErrorRef.current = onError;
    onSuccessRef.current = onSuccess;
  });

  useEffect(() => {
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        const el = holder.current;
        if (cancelled || !el || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          ux_mode: "popup",
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async ({ credential }) => {
            if (!credential) return onErrorRef.current("Google did not return a sign-in. Please try again.");
            try {
              const me = await api.post<Me>("/auth/google", { credential });
              qc.setQueryData(["me"], me);
              postSessionSignal({ type: "login", userId: me.user.id });
              if (onSuccessRef.current) onSuccessRef.current();
              else router.replace(next);
            } catch (e) {
              onErrorRef.current(errorMessage(e));
            }
          },
        });
        window.google.accounts.id.renderButton(el, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: Math.min(400, Math.max(200, el.clientWidth)), logo_alignment: "left" });
      })
      .catch((e: unknown) => onErrorRef.current(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [clientId, next, qc, router]);

  return <div ref={holder} className="flex min-h-11 w-full justify-center" aria-label="Continue with Google" />;
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-current">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/** "Continue with Google / GitHub", shown only for the providers the server has switched on. Nothing secret is ever sent to the browser. */
export function ProviderButtons({ onError, onSuccess, next: fixedNext, divider = true }: { onError: (message: string) => void; onSuccess?: () => void; next?: string; divider?: boolean }) {
  const [urlNext, setUrlNext] = useState("/dashboard");
  useEffect(() => setUrlNext(safeNext(new URLSearchParams(window.location.search).get("next"))), []);
  // `next` sets where to land afterwards (default: the ?next= of the sign-in page); `divider={false}` drops the "or" line outside a sign-in form.
  const next = fixedNext ? safeNext(fixedNext) : urlNext;
  const providers = useQuery({ queryKey: ["providers"], queryFn: () => api.get<Providers>("/auth/providers"), staleTime: 5 * 60_000, retry: false });
  const p = providers.data;
  if (!p || (!p.google_client_id && !p.github)) return null;

  return (
    <div role="group" aria-label="Sign in with a provider" className={divider ? "mb-5 space-y-3" : "space-y-3"}>
      {p.google_client_id && <GoogleButton clientId={p.google_client_id} next={next} onError={onError} onSuccess={onSuccess} />}
      {p.github && (
        <a
          href={`/api/auth/github/start?next=${encodeURIComponent(next)}`}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 text-[15px] font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface-3"
        >
          <GitHubMark /> Continue with GitHub
        </a>
      )}
      {divider && (
        <div className="flex items-center gap-3 pt-1 text-[12px] uppercase tracking-wide text-subtle">
          <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
        </div>
      )}
    </div>
  );
}
