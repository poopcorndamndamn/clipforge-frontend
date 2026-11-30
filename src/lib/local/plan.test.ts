import { describe, expect, it } from "vitest";
import type { DeviceVerdict } from "./benchmark";
import { planEngine } from "./plan";
import type { LocalPrefs } from "./prefs";

const prefs: LocalPrefs = { size: "auto", useGpu: true, cpuWorkers: 4 };
const verdict = (ratio: number | null): DeviceVerdict => ({ at: 0, gpuX: ratio === null ? null : ratio * 2.6, cpuX: 2.6, ratio, encodeFps: 120, encodeHardware: true, note: "" });

describe("planEngine", () => {
  it("uses the CPU when WebGPU is missing or switched off", () => {
    expect(planEngine(prefs, null, false)).toMatchObject({ useGpu: false, size: "tiny", cpuWorkers: 4 });
    expect(planEngine({ ...prefs, useGpu: false }, verdict(20), true)).toMatchObject({ useGpu: false, size: "tiny" });
  });

  it("races the GPU without trusting it when there is no speed test yet", () => {
    const p = planEngine(prefs, null, true);
    expect(p).toMatchObject({ useGpu: true, size: "tiny", cpuWorkers: 4 });
    expect(p.reason).toMatch(/faster/);
  });

  it("drops a GPU that the test found slower than one CPU thread", () => {
    const p = planEngine(prefs, verdict(0.5), true);
    expect(p).toMatchObject({ useGpu: false, cpuWorkers: 4 });
    expect(p.reason).toContain("2.0× slower");
    expect(planEngine(prefs, verdict(null), true).useGpu).toBe(true); // GPU failed in the test: the race still protects the run
  });

  it("lets GPU and CPU share the work when the GPU is a little faster", () => {
    expect(planEngine(prefs, verdict(2.5), true)).toMatchObject({ useGpu: true, size: "tiny", cpuWorkers: 4 });
  });

  it("lets a much faster GPU lead with a more accurate model, leaving the CPU free", () => {
    expect(planEngine(prefs, verdict(5), true)).toMatchObject({ useGpu: true, size: "base", cpuWorkers: 1 });
    expect(planEngine(prefs, verdict(14), true)).toMatchObject({ useGpu: true, size: "small", cpuWorkers: 1 });
  });

  it("never overrides a model the owner chose", () => {
    expect(planEngine({ ...prefs, size: "tiny" }, verdict(14), true)).toMatchObject({ size: "tiny", cpuWorkers: 1 });
    expect(planEngine({ ...prefs, size: "base" }, verdict(0.5), true)).toMatchObject({ size: "base", useGpu: false });
  });
});
