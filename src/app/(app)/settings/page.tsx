"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Cpu, Gauge, Palette, Server, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/confirm";
import { BrandSettings } from "@/components/app/brand-settings";
import { ProviderButtons } from "@/components/auth/provider-buttons";
import { DeviceSettings } from "@/components/app/device-settings";
import { ErrorState, KeyValue, PageHeader, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/form";
import { api, ApiError, isReauthRequired, REAUTH_MESSAGE } from "@/lib/api";
import { clearDeviceData } from "@/lib/logout";
import { useApiQuery, useSession } from "@/lib/session";
import type { Engines, Limits, Me, Usage } from "@/lib/types";
import { formatBytes, formatNumber } from "@/lib/utils";

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your account, how hard this device works, usage and the server engines." />
      <Tabs defaultValue="account">
        <TabsList>
          <TabsTrigger value="account">
            <UserCog className="size-4" /> My account
          </TabsTrigger>
          <TabsTrigger value="brand">
            <Palette className="size-4" /> Brand kit
          </TabsTrigger>
          <TabsTrigger value="device">
            <Cpu className="size-4" /> This device
          </TabsTrigger>
          <TabsTrigger value="usage">
            <Gauge className="size-4" /> Usage &amp; limits
          </TabsTrigger>
          <TabsTrigger value="system">
            <Server className="size-4" /> Processing engines
          </TabsTrigger>
        </TabsList>
        <TabsContent value="account">
          <Account />
        </TabsContent>
        <TabsContent value="brand">
          <BrandSettings />
        </TabsContent>
        <TabsContent value="device">
          <DeviceSettings />
        </TabsContent>
        <TabsContent value="usage">
          <UsageTab />
        </TabsContent>
        <TabsContent value="system">
          <SystemTab />
        </TabsContent>
      </Tabs>
    </>
  );
}

/**
 * Remembers that a provider sign-in was started to confirm a sensitive step, because that sign-in is a full-page redirect. Holds the step
 * ("delete" or "password"), the account it was for and when. It is honoured only for the same account and for 10 minutes (the window the
 * server uses); anything else is dropped, so a stale or foreign flag can never open the delete dialog.
 */
const REAUTH_FLAG = "cf-reauth";
const REAUTH_WINDOW_MS = 10 * 60_000;
type ReauthKind = "delete" | "password";
const writeReauthFlag = (value: { kind: ReauthKind; userId: string } | null) => {
  try {
    if (value) window.sessionStorage.setItem(REAUTH_FLAG, JSON.stringify({ ...value, at: Date.now() }));
    else window.sessionStorage.removeItem(REAUTH_FLAG);
  } catch {
    // Storage blocked: the flag only reopens the dialog after a redirect, so nothing else is lost.
  }
};
/** True once when a fresh flag of this kind exists for this account. A flag for another account, an expired one or an unreadable one is removed. */
const takeReauthFlag = (kind: ReauthKind, userId: string): boolean => {
  try {
    const raw = window.sessionStorage.getItem(REAUTH_FLAG);
    if (!raw) return false;
    const flag: unknown = JSON.parse(raw);
    const mine = typeof flag === "object" && flag !== null && "userId" in flag && "at" in flag && flag.userId === userId && typeof flag.at === "number" && Date.now() - flag.at < REAUTH_WINDOW_MS;
    if (!mine) {
      window.sessionStorage.removeItem(REAUTH_FLAG);
      return false;
    }
    if (!("kind" in flag) || flag.kind !== kind) return false; // the other panel on this page takes it
    window.sessionStorage.removeItem(REAUTH_FLAG);
    return true;
  } catch {
    return false;
  }
};

const FRIENDLY_FAILURE = "That did not work. Check your connection and try again.";

/** Tiny helper: run an async action with a busy flag (errors surface as toasts). */
function useAction(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async () => {
      setBusy(true);
      try {
        await fn();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : FRIENDLY_FAILURE);
      } finally {
        setBusy(false);
      }
    },
  };
}

/* ---------------------------------------------------------------- account */
function Account() {
  const { user } = useSession();
  const hasPw = user.password_set !== false;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [name, setName] = useState(user.name);
  const [lang, setLang] = useState(user.default_language ?? "en");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwCode, setPwCode] = useState<string | null>(null);
  const [reauth, setReauth] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (takeReauthFlag("password", user.id)) setConfirmed(true);
  }, [user.id]);

  const patchMe = async (body: { name?: string; default_language?: string; external_ai_consent?: boolean }) => {
    const me = await api.patch<Me>("/auth/me", body);
    qc.setQueryData(["me"], me);
  };
  const saveName = useAction(async () => {
    await patchMe({ name: name.trim() });
    toast.success("Profile updated");
  });
  const saveLang = useAction(async () => {
    await patchMe({ default_language: lang.trim() || "en" });
    toast.success("Language saved");
  });
  const consent = useAction(async () => {
    await patchMe({ external_ai_consent: !user.external_ai_consent });
  });
  const changePw = useAction(async () => {
    setPwErr(null);
    setPwCode(null);
    if (next.length < 10) {
      setReauth(false);
      setPwErr("Use at least 10 characters.");
      return;
    }
    try {
      // An account made with Google or GitHub has no password yet: it can set one without a current password, but only shortly after signing in with the provider.
      await api.post("/auth/change-password", hasPw ? { current_password: cur, new_password: next } : { new_password: next });
      setCur("");
      setNext("");
      setReauth(false);
      setConfirmed(false);
      writeReauthFlag(null);
      if (!hasPw) await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success(hasPw ? "Password changed. Your other devices were signed out." : "Password set. You can now sign in with your email and password too.");
    } catch (e) {
      setReauth(isReauthRequired(e));
      setConfirmed(false);
      setPwCode(e instanceof ApiError ? e.code : null);
      if (isReauthRequired(e)) writeReauthFlag({ kind: "password", userId: user.id });
      setPwErr(isReauthRequired(e) ? REAUTH_MESSAGE : e instanceof ApiError ? e.message : "Could not change the password. Check your connection and try again.");
    }
  });
  // A wrong current password is reported under the current-password field; every other failure under the new one.
  const curErr = pwErr && hasPw && !reauth && !confirmed && (pwCode === "wrong_password" || pwCode === "too_many_attempts") ? pwErr : undefined;
  const newErr = curErr ? undefined : pwErr ?? undefined;
  const resend = useAction(async () => {
    const r = await api.post<{ already_verified: boolean; email_configured: boolean }>("/auth/resend-verification");
    toast[r.email_configured ? "success" : "warning"](r.already_verified ? "Already confirmed" : r.email_configured ? "Confirmation email sent" : "Email delivery isn't configured on this server");
  });
  const others = useAction(async () => {
    const r = await confirm({ title: "Sign out of other devices?", description: "Every other browser and device is signed out. This one stays signed in.", confirmLabel: "Sign out others" });
    if (r.confirmed) {
      await api.post("/auth/logout-others");
      toast.success("Other sessions were signed out");
    }
  });

  return (
    <div className="max-w-2xl space-y-5">
      <Panel className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Profile</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void saveName.run();
          }}
        >
          <Field label="Name" htmlFor="a-name">
            <Input id="a-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="a-email" hint={user.email_verified ? "Confirmed" : "Not confirmed yet"}>
            <div className="flex gap-2">
              <Input id="a-email" value={user.email} disabled />
              {!user.email_verified && (
                <Button type="button" variant="secondary" loading={resend.busy} onClick={() => void resend.run()}>
                  Resend confirmation
                </Button>
              )}
            </div>
          </Field>
          <Button type="submit" variant="primary" disabled={!name.trim() || name.trim() === user.name} loading={saveName.busy}>
            Save profile
          </Button>
        </form>
      </Panel>

      <Panel>
        <PanelHeader title="Processing" />
        <div className="divide-y divide-border">
          <form
            className="space-y-3 px-5 py-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveLang.run();
            }}
          >
            <Field label="Default transcript language" htmlFor="s-lang" hint="A hint for speech recognition. Use a code like en, es, de.">
              <div className="flex gap-2">
                <Input id="s-lang" value={lang} maxLength={16} onChange={(e) => setLang(e.target.value)} />
                <Button type="submit" variant="secondary" disabled={lang.trim() === user.default_language} loading={saveLang.busy}>
                  Save
                </Button>
              </div>
            </Field>
          </form>
          <div className="flex items-start justify-between gap-6 px-5 py-4">
            <label htmlFor="s-ai" className="min-w-0 cursor-pointer">
              <span className="flex items-center gap-2 text-[13.5px] font-medium">
                Allow external AI processing {user.external_ai_consent && <Badge tone="warning">Sends data off-machine</Badge>}
              </span>
              <span className="mt-0.5 block text-[13px] text-muted">
                Off by default. Local processing (FFmpeg, PySceneDetect, local Whisper) never leaves this machine. Turning this on only permits an externally configured transcription provider if the server has credentials for one; audio would then be
                sent to that provider.
              </span>
            </label>
            <Switch id="s-ai" checked={user.external_ai_consent} disabled={consent.busy} onCheckedChange={() => void consent.run()} />
          </div>
        </div>
      </Panel>

      <Panel className="p-5">
        <h2 className={`text-sm font-semibold ${hasPw ? "mb-4" : "mb-1"}`}>{hasPw ? "Password" : "Set a password"}</h2>
        {!hasPw && <p className="mb-4 text-[13px] text-muted">You sign in with Google or GitHub, so this account has no password. Setting one is optional and lets you also sign in with your email.</p>}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void changePw.run();
          }}
        >
          {hasPw && (
            <Field label="Current password" htmlFor="a-cur" error={curErr}>
              <Input id="a-cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
            </Field>
          )}
          <Field label="New password" htmlFor="a-new" error={newErr} hint="At least 10 characters. Changing it signs out every other device.">
            <Input id="a-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" disabled={hasPw && !cur} loading={changePw.busy}>
            {hasPw ? "Change password" : "Set password"}
          </Button>
        </form>
        {confirmed && (
          <p role="status" className="mt-4 flex items-center gap-2 border-t border-border pt-4 text-[13px] text-foreground">
            <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> Confirmed. Press {hasPw ? "Change password" : "Set password"} again.
          </p>
        )}
        {reauth && !confirmed && (
          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-3 text-[13px] text-muted">Sign in with your provider again to confirm it is you.</p>
            <ProviderButtons
              next="/settings"
              divider={false}
              onError={(m) => setPwErr(m)}
              onSuccess={() => {
                setReauth(false);
                setPwErr(null);
                setConfirmed(true);
                writeReauthFlag(null);
              }}
            />
          </div>
        )}
      </Panel>

      <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Sessions</h2>
          <p className="text-[13px] text-muted">Lost a device or used a shared computer? Sign out everywhere else. Signing out ends your session in every browser and on every device. Each browser removes its saved copies of your videos the next time it contacts the server.</p>
        </div>
        <Button variant="secondary" loading={others.busy} onClick={() => void others.run()}>
          Sign out other devices
        </Button>
      </Panel>

      <DeleteAccount />
    </div>
  );
}

/** Permanent deletion: everything the account owns is removed from the server. Needs the password and the word DELETE. */
function DeleteAccount() {
  const qc = useQueryClient();
  const router = useRouter();
  const { user } = useSession();
  const needsPassword = user.password_set !== false;
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [reauth, setReauth] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (takeReauthFlag("delete", user.id)) {
      setOpen(true);
      setConfirmed(true);
    }
  }, [user.id]);
  const del = useAction(async () => {
    setErr(null);
    try {
      // An account that only ever signed in with Google or GitHub has no password: the server then asks for a recent provider sign-in instead.
      await api.post("/auth/delete-account", needsPassword ? { password, confirm: "DELETE" } : { confirm: "DELETE" });
    } catch (e) {
      setReauth(isReauthRequired(e));
      setConfirmed(false);
      if (isReauthRequired(e)) writeReauthFlag({ kind: "delete", userId: user.id });
      setErr(isReauthRequired(e) ? REAUTH_MESSAGE : e instanceof ApiError ? e.message : "Could not delete the account. Check your connection and try again.");
      return;
    }
    qc.clear();
    try {
      // Stops on-device jobs and removes the videos this browser kept for the account.
      await clearDeviceData();
      toast.success("Your account and everything in it were deleted.");
    } catch (e) {
      console.warn("Could not remove the saved copies after deleting the account", e);
      toast.warning("Your account was deleted, but this browser could not remove its saved copies of your videos. Clear this site's data in the browser settings to remove them.");
    }
    router.replace("/");
  });
  const reset = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setPassword("");
      setWord("");
      setErr(null);
      setReauth(false);
      setConfirmed(false);
      writeReauthFlag(null);
    }
  };
  return (
    <>
      <Panel className="flex flex-wrap items-center justify-between gap-4 border-danger/40 p-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Delete account</h2>
          <p className="text-[13px] text-muted">Permanently removes your projects, videos, clips, renders and sign-in from this server, and the copies of videos this browser kept for you. Other browsers where you used Hilitr remove theirs the next time they contact the server. Files saved on your own computer are not touched. This cannot be undone.</p>
        </div>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </Panel>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              Everything in the account {user.email} is deleted for good. {needsPassword ? "Type your password and the word DELETE in capitals to confirm." : "Type the word DELETE in capitals to confirm."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {needsPassword && (
              <Field label="Password" htmlFor="d-pw">
                <Input id="d-pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            )}
            <Field label="Type DELETE" htmlFor="d-word" hint="In capitals, exactly as shown.">
              <Input id="d-word" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
            </Field>
            {confirmed && !err && (
              <p role="status" className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-[13px] text-foreground">
                <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden /> Confirmed. Press Delete everything again.
              </p>
            )}
            {err && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger">
                {err}
              </div>
            )}
            {reauth && (
              <ProviderButtons
                next="/settings"
                divider={false}
                onError={(m) => setErr(m)}
                onSuccess={() => {
                  setReauth(false);
                  setErr(null);
                  setConfirmed(true);
                  writeReauthFlag(null);
                }}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => reset(false)}>
              Keep my account
            </Button>
            <Button variant="danger" disabled={(needsPassword && !password) || word !== "DELETE"} loading={del.busy} onClick={() => void del.run()}>
              Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------------------------------------------------------------- usage */
function UsageTab() {
  const { data, error, refetch } = useApiQuery<Usage>(["usage"], "/usage");
  const limits = useApiQuery<Limits>(["limits"], "/limits");
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <SkeletonRows rows={3} />;
  const l = limits.data;
  return (
    <div className="grid grid-cols-1 max-w-4xl gap-5 lg:grid-cols-2">
      <Panel className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Your usage</h2>
        <dl className="divide-y divide-border">
          <KeyValue label="Storage used">{formatBytes(data.storage_bytes)}</KeyValue>
          <KeyValue label="Source videos">{formatBytes(data.storage_breakdown.media)}</KeyValue>
          <KeyValue label="Exports">{formatBytes(data.storage_breakdown.exports)}</KeyValue>
          <KeyValue label="Video processed this month">{formatNumber(data.processing_minutes)} min</KeyValue>
          <KeyValue label="Exports this month">{data.exports_this_month}</KeyValue>
        </dl>
      </Panel>
      <Panel className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Upload limits</h2>
        <dl className="divide-y divide-border">
          <KeyValue label="Largest upload">{l ? formatBytes(l.max_upload_bytes) : "…"}</KeyValue>
          <KeyValue label="Longest video">{l ? `${l.max_video_minutes} minutes` : "…"}</KeyValue>
        </dl>
        <p className="mt-4 text-[13px] text-muted">These limits are enforced by the server on every upload.</p>
      </Panel>
    </div>
  );
}

/* ---------------------------------------------------------------- engines */
function SystemTab() {
  const { data, error, refetch } = useApiQuery<Engines>(["engines"], "/engines");
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <SkeletonRows rows={3} />;
  return (
    <div className="max-w-3xl space-y-5">
      <Panel>
        <PanelHeader title="Server processing" description="Used only for videos you upload to the server. Videos kept on your device never reach it." />
        <dl className="divide-y divide-border px-5">
          <KeyValue label="FFmpeg">
            <span className="font-mono text-xs">{data.ffmpeg}</span>
          </KeyValue>
          <KeyValue label="Scene detection">
            {data.scene_detection.id === "pyscenedetect" ? <Badge tone="success">PySceneDetect {data.scene_detection.version}</Badge> : <Badge tone="warning">FFmpeg fallback</Badge>}
          </KeyValue>
        </dl>
      </Panel>
      <Panel>
        <PanelHeader title="Server graphics card" description="Used by the server for clips it renders and videos it transcribes. Only used after a real test shows it works and keeps the picture quality." />
        <dl className="divide-y divide-border px-5">
          <KeyValue label="Card">{data.gpu.probing ? "Testing…" : (data.gpu.gpu_name ?? "None detected")}{data.gpu.vram_mb ? ` · ${Math.round(data.gpu.vram_mb / 1024)} GB` : ""}</KeyValue>
          <KeyValue label="Video encoding">
            {data.gpu.probing ? "Testing…" : data.gpu.encoder ? <Badge tone="success">{data.gpu.encoder}</Badge> : <Badge tone="neutral">CPU (x264)</Badge>}
          </KeyValue>
          <KeyValue label="Speech recognition">
            {data.gpu.probing ? "Testing…" : data.gpu.whisper_device === "cuda" ? <Badge tone="success">GPU (CUDA)</Badge> : <Badge tone="neutral">CPU</Badge>}
          </KeyValue>
        </dl>
        {!data.gpu.probing && (data.gpu.encoder_note || data.gpu.whisper_note) && (
          <p className="px-5 pb-3 pt-2 text-xs text-muted">
            {data.gpu.encoder_note}
            {data.gpu.whisper_device !== "cuda" && data.gpu.whisper_note ? ` Speech: ${data.gpu.whisper_note}.` : ""}
          </p>
        )}
      </Panel>
      <Panel>
        <PanelHeader title="Transcription engines" />
        <ul className="divide-y divide-border">
          {data.transcription.map((t) => (
            <li key={t.id} className="flex items-start gap-3 px-5 py-3.5">
              {t.available ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <AlertCircle className="mt-0.5 size-4 shrink-0 text-subtle" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[13.5px] font-medium">
                  {t.label} <Badge tone={t.local ? "success" : "warning"}>{t.local ? "Local" : "External"}</Badge>
                </div>
                <div className="text-xs text-muted">{t.available ? "Available" : t.reason}</div>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
