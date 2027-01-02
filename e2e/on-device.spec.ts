import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { probeMp4, registerViaUI } from "./helpers";

const FIXTURE = process.env.CF_FIXTURE ?? path.resolve(__dirname, "fixtures/speech-2min.mp4");

/**
 * The default mode: the video never leaves the browser. The browser transcribes it (Whisper in workers; the model weights
 * are fetched from Hugging Face on the first run), the API only ranks moments, and the clip is rendered in the browser
 * and saved as a normal download. Needs network access to huggingface.co and a browser with H.264 encode (the Playwright
 * Chromium build qualifies; the test skips itself if the browser reports it cannot encode H.264).
 */
test.describe("on-device processing in a real browser", () => {
  test.skip(!fs.existsSync(FIXTURE), `fixture video not found: ${FIXTURE} (set CF_FIXTURE)`);

  test("add video without uploading → transcribe → moments → render on this device → download", async ({ page, request }) => {
    test.setTimeout(30 * 60_000);
    for (const asset of [
      "transformers.min.js",
      "ort-wasm-simd-threaded.jsep.mjs",
      "ort-wasm-simd-threaded.jsep.wasm",
      "ort-wasm-simd-threaded.asyncify.mjs",
      "ort-wasm-simd-threaded.asyncify.wasm",
      "ort.wasm.min.mjs",
    ]) {
      const response = await request.head(`/vendor/${asset}`);
      expect(response.ok(), `Missing /vendor/${asset} (HTTP ${response.status()}). Run node scripts/vendor-local-ai.mjs.`).toBe(true);
    }
    await registerViaUI(page, { name: "Dev Ice" });
    // An analysis on this computer changes no scene cuts on the server, so the page must not keep asking for them.
    let sceneRequests = 0;
    page.on("request", (r) => void (/\/api\/media\/[^/]+\/scenes$/.test(new URL(r.url()).pathname) && sceneRequests++));

    const canEncode = await page.evaluate(async () => {
      if (typeof VideoEncoder === "undefined") return false;
      const base = { codec: "avc1.640028", width: 1280, height: 720, bitrate: 4_000_000, framerate: 30 };
      return (await VideoEncoder.isConfigSupported(base)).supported === true;
    });
    test.skip(!canEncode, "this browser cannot encode H.264");

    // nothing may be sent to the upload API while working on-device
    const uploads: string[] = [];
    page.on("request", (r) => {
      if (/\/api\/(projects\/[^/]+\/uploads|uploads\/)/.test(r.url()) || /\/api\/projects\/[^/]+\/media$/.test(r.url())) uploads.push(r.url());
    });

    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill("On-device project");
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "On-device project" })).toBeVisible();

    await page.getByRole("button", { name: "Upload video" }).first().click();
    await expect(page.getByRole("button", { name: /On this device/ })).toHaveAttribute("aria-pressed", "true");
    await page.locator('label input[type="file"]').first().setInputFiles(FIXTURE);
    await page.getByLabel("Title").fill("Device talk");
    await page.getByRole("button", { name: "Add & analyse" }).click();

    // the page opens at once; analysis runs in this tab with live progress, then the server ranks the moments
    await expect(page).toHaveURL(/\/media\//);
    await expect(page.getByRole("heading", { level: 1, name: "Device talk" })).toBeVisible();
    await expect(page.getByText("Stored")).toBeVisible();
    await expect(page.getByText("On your computer only")).toBeVisible();
    await expect(page.getByText("Ready", { exact: true }).first()).toBeVisible({ timeout: 8 * 60_000 });

    await page.getByRole("tab", { name: /Transcript/ }).click();
    // the step line reads "N segments" once the browser has also finished looking for the speaker in every clip,
    // which happens after "Ready" and takes a while on a busy machine
    await expect(page.getByText(/^\d+ segments$/)).toBeVisible({ timeout: 12 * 60_000 });
    // which engine did the work is kept under Technical details
    await page.getByText("Technical details").click();
    await expect(page.getByText(/^whisper-/)).toBeVisible();
    const transcript = (await page.locator("main").innerText()).toLowerCase();
    expect(transcript).toMatch(/interest|savings|budget|telescope|galaxy|invest|debt|retirement|star|finance/);

    await page.getByRole("tab", { name: /Suggested moments/ }).click();
    await expect(page.getByText("AI semantic").first()).toBeVisible();
    // the browser also timed every spoken word and looked for the speaker in each clip (nobody is on screen in this test
    // video, so the answer is "keep a steady crop"); both results reach the server as plain numbers, never as video
    const clips = (await (await page.request.get("/api/clips")).json()) as { id: string; framing: { mode: string } | null }[];
    expect(clips.length).toBeGreaterThan(0);
    expect(clips.every((c) => c.framing !== null), "every suggested clip was analysed for a speaker on this device").toBe(true);
    const cues = (await (await page.request.get(`/api/clips/${clips[0]!.id}/captions`)).json()) as { cues: { words?: unknown[] | null }[] };
    expect(cues.cues[0]?.words?.length ?? 0, "captions carry the real time of each word").toBeGreaterThan(0);

    await page.getByRole("button", { name: "Edit clip" }).first().click();
    await expect(page).toHaveURL(/\/editor\//);

    // render on this device: the file arrives as a browser download, the server only records it
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 12 * 60_000 }),
      page.getByRole("button", { name: "Render export" }).click(),
    ]);
    const out = path.join(os.tmpdir(), `pw-device-${Date.now()}.mp4`);
    await download.saveAs(out);
    const info = probeMp4(out);
    expect([info.width, info.height], "9:16 export at the default (best) resolution: 1080p").toEqual([1080, 1920]);
    expect(info.duration).toBeGreaterThan(5);
    expect(info.duration).toBeLessThan(70);
    expect(info.hasAudio).toBe(true);
    fs.rmSync(out, { force: true });

    await expect(page.getByText("Saved on your device").first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("link", { name: "Exports" }).first().click();
    await expect(page.getByText(/Saved on your device/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Download MP4/ })).toHaveCount(0); // the server holds no file

    expect(uploads, "no video bytes may be uploaded in on-device mode").toEqual([]);
    const ex = (await (await page.request.get("/api/exports")).json()) as { id: string; local: boolean; status: string }[];
    expect(ex[0]).toMatchObject({ local: true, status: "ready" });
    const dl = await page.request.get(`/api/exports/${ex[0]!.id}/download`);
    expect(dl.status()).toBe(409);
    expect((await request.get(`/api/exports/${ex[0]!.id}`)).status()).toBe(401);
    expect(sceneRequests, "the scene list is asked for on page loads and once at the end, not every few seconds").toBeLessThanOrEqual(6);
  });
});
