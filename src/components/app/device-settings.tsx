"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { KeyValue, Panel, PanelHeader } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/controls";
import { Field } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { type DeviceCaps, blockingReason, describeCaps, detectCaps } from "@/lib/local/capabilities";
import { Button } from "@/components/ui/button";
import { type DeviceVerdict, benchmarkDevice, readVerdict } from "@/lib/local/benchmark";
import { planEngine } from "@/lib/local/plan";
import { useLocalPrefs } from "@/lib/local/prefs";

/** What this computer can do, and how hard CLIPFORGE may use it. Saved in this browser only. */
export function DeviceSettings() {
  const [caps, setCaps] = useState<DeviceCaps | null>(null);
  const [prefs, setPrefs] = useLocalPrefs();
  const [verdict, setVerdict] = useState<DeviceVerdict | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  useEffect(() => setVerdict(readVerdict()), []);
  const runTest = async () => {
    setTestError(null);
    setTesting("Starting");
    try {
      setVerdict(await benchmarkDevice(setTesting));
    } catch (e) {
      setTestError(e instanceof Error ? e.message : "The test could not run.");
    } finally {
      setTesting(null);
    }
  };
  const plan = planEngine(prefs, verdict, !!caps?.webGpu);
  useEffect(() => void detectCaps().then(setCaps), []);
  const blocked = caps ? blockingReason(caps) : null;
  const maxWorkers = Math.max(1, Math.min(8, Math.floor((caps?.cores ?? 4) * 0.75)));

  return (
    <div className="max-w-3xl space-y-5">
      <Panel>
        <PanelHeader title="This device" description="Clips are found and cut by your own computer, in this browser tab. Nothing about your footage is sent anywhere." />
        {!caps ? (
          <p className="px-5 py-4 text-[13px] text-muted">Checking your hardware…</p>
        ) : (
          <>
            <div className="flex items-start gap-3 px-5 py-3.5">
              {blocked ? <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />}
              <div className="text-[13.5px]">
                <div className="font-medium">{blocked ? "This browser cannot cut clips on-device" : "Ready to work on this device"}</div>
                <div className="text-xs text-muted">{blocked ?? describeCaps(caps)}</div>
              </div>
            </div>
            <dl className="divide-y divide-border px-5">
              <KeyValue label="Video cutting (WebCodecs)">{caps.webCodecs ? <Badge tone="success">Available</Badge> : <Badge tone="danger">Missing</Badge>}</KeyValue>
              <KeyValue label="H.264 encoding">
                {caps.h264Encode === "hardware" ? <Badge tone="success">GPU hardware</Badge> : caps.h264Encode === "software" ? <Badge tone="warning">CPU software</Badge> : <Badge tone="danger">Unavailable</Badge>}
              </KeyValue>
              <KeyValue label="Graphics (WebGPU)">{caps.webGpu ? <Badge tone="success">{caps.gpuName ?? "Available"}</Badge> : <Badge tone="neutral">Not available</Badge>}</KeyValue>
              <KeyValue label="CPU threads">{caps.cores}</KeyValue>
              {caps.memoryGb != null && <KeyValue label="Memory">{caps.memoryGb >= 8 ? "8 GB or more" : `${caps.memoryGb} GB`}</KeyValue>}
            </dl>
          </>
        )}
      </Panel>

      <Panel className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Graphics card</h2>
            <p className="mt-1 max-w-md text-xs text-muted">A 20 second test of how fast your graphics card and one CPU thread read speech, and how fast this browser encodes 1080p video. The result decides what CLIPFORGE uses on this computer.</p>
          </div>
          <Button variant="secondary" size="sm" loading={testing !== null} disabled={!caps?.webCodecs} onClick={() => void runTest()}>
            {verdict ? "Test again" : "Test my graphics card"}
          </Button>
        </div>
        {testing && <p className="text-xs text-muted" role="status">{testing}…</p>}
        {testError && <p className="text-xs text-danger">{testError}</p>}
        {verdict && (
          <dl className="divide-y divide-border">
            <KeyValue label="One CPU thread">{verdict.cpuX.toFixed(1)}× real time</KeyValue>
            <KeyValue label="Graphics card">{verdict.gpuX === null ? <Badge tone="neutral">Not usable for speech</Badge> : `${verdict.gpuX.toFixed(1)}× real time`}</KeyValue>
            <KeyValue label="Video encoding">
              {verdict.encodeFps === null ? "Unavailable" : (
                <>
                  {verdict.encodeFps} frames/s at 1080p <Badge tone={verdict.encodeHardware ? "success" : "warning"}>{verdict.encodeHardware ? "GPU hardware" : "CPU software"}</Badge>
                </>
              )}
            </KeyValue>
          </dl>
        )}
        {verdict?.note && <p className="text-xs text-warning">{verdict.note}</p>}
        <p className="rounded-lg border border-border bg-surface-2/60 px-3 py-2 text-[12.5px]">
          <span className="font-medium">What will be used:</span> {plan.reason}
        </p>
      </Panel>

      <Panel className="space-y-5 p-5">
        <div>
          <h2 className="text-sm font-semibold">Speech recognition</h2>
          <p className="mt-1 text-xs text-muted">Used to read the video and suggest moments. These choices only affect this browser.</p>
        </div>
        <Field label="Model" htmlFor="dev-model" hint="Automatic uses the fast model, and a more accurate one when your graphics card is much faster than your CPU. Accurate makes fewer mistakes with names and jargon.">
          <Select value={prefs.size} onValueChange={(v) => setPrefs({ size: v as "auto" | "tiny" | "base" })}>
            <SelectTrigger id="dev-model">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Automatic (recommended)</SelectItem>
              <SelectItem value="tiny">Fast (tiny model, about 40 MB download)</SelectItem>
              <SelectItem value="base">Accurate (base model, about 200 MB download)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="CPU workers" htmlFor="dev-workers" hint="Each worker uses one CPU thread. More is faster until your cores are busy.">
          <Select value={String(prefs.cpuWorkers)} onValueChange={(v) => setPrefs({ cpuWorkers: Number(v) })}>
            <SelectTrigger id="dev-workers">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: maxWorkers }, (_, i) => i + 1).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} worker{n > 1 ? "s" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="flex items-start justify-between gap-4">
          <div>
            <label htmlFor="dev-gpu" className="text-[13.5px] font-medium">
              Let the GPU help
            </label>
            <p className="text-xs text-muted">The GPU is tried first and kept only if it beats a CPU thread, so a slow integrated graphics chip never holds things up.</p>
          </div>
          <Switch id="dev-gpu" checked={prefs.useGpu && !!caps?.webGpu} disabled={!caps?.webGpu} onCheckedChange={(v) => setPrefs({ useGpu: v })} />
        </div>
      </Panel>
    </div>
  );
}
