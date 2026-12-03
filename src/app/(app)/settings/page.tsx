"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Cpu, Gauge, Palette, Server, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/confirm";
import { BrandSettings } from "@/components/app/brand-settings";
import { DeviceSettings } from "@/components/app/device-settings";
import { ErrorState, KeyValue, PageHeader, Panel, PanelHeader, SkeletonRows } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Field, Input } from "@/components/ui/form";
import { api, ApiError } from "@/lib/api";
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
        toast.error(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        setBusy(false);
      }
    },
  };
}

/* ---------------------------------------------------------------- account */
function Account() {
  const { user } = useSession();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [name, setName] = useState(user.name);
  const [lang, setLang] = useState(user.default_language ?? "en");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [pwErr, setPwErr] = useState<string | null>(null);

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
    try {
      await api.post("/auth/change-password", { current_password: cur, new_password: next });
      setCur("");
      setNext("");
      toast.success("Password changed. Your other devices were signed out.");
    } catch (e) {
      setPwErr(e instanceof ApiError ? e.message : "Could not change the password");
    }
  });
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
        <h2 className="mb-4 text-sm font-semibold">Password</h2>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void changePw.run();
          }}
        >
          <Field label="Current password" htmlFor="a-cur">
            <Input id="a-cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="New password" htmlFor="a-new" error={pwErr ?? undefined} hint="At least 10 characters. Changing it signs out every other device.">
            <Input id="a-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" disabled={!cur || next.length < 10} loading={changePw.busy}>
            Change password
          </Button>
        </form>
      </Panel>

      <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-sm font-semibold">Sessions</h2>
          <p className="text-[13px] text-muted">Lost a device or used a shared computer? Sign out everywhere else.</p>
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
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [word, setWord] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const del = useAction(async () => {
    setErr(null);
    try {
      await api.post("/auth/delete-account", { password, confirm: "DELETE" });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not delete the account");
      return;
    }
    qc.clear();
    toast.success("Your account and everything in it were deleted.");
    router.replace("/");
  });
  const reset = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setPassword("");
      setWord("");
      setErr(null);
    }
  };
  return (
    <>
      <Panel className="flex flex-wrap items-center justify-between gap-4 border-danger/40 p-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Delete account</h2>
          <p className="text-[13px] text-muted">Permanently removes your projects, videos, clips, renders and sign-in from this server. Files saved on your own computer are not touched. This cannot be undone.</p>
        </div>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </Panel>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>Everything you made on this server is deleted for good. Type your password and the word DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <Field label="Password" htmlFor="d-pw" error={err ?? undefined}>
              <Input id="d-pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Type DELETE" htmlFor="d-word">
              <Input id="d-word" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => reset(false)}>
              Keep my account
            </Button>
            <Button variant="danger" disabled={!password || word !== "DELETE"} loading={del.busy} onClick={() => void del.run()}>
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
    <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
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
