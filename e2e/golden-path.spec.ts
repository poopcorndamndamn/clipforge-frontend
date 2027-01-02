import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { probeMp4, registerViaUI } from "./helpers";

const FIXTURE = process.env.CF_FIXTURE ?? path.resolve(__dirname, "fixtures/speech-2min.mp4");

test.describe("golden path in a real browser", () => {
  test.skip(!fs.existsSync(FIXTURE), `fixture video not found: ${FIXTURE} (set CF_FIXTURE; see backend/tests/e2e/make_long_video.py)`);

  test("upload → process → AI moments → edit captions → render 1:1 → download", async ({ page, request }) => {
    test.setTimeout(25 * 60_000);

    // ------------------------------------------------------------ account + project
    await registerViaUI(page, { name: "Gina Golden" });
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill("Golden Path Project");
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Golden Path Project" })).toBeVisible();

    // ------------------------------------------------------------ resumable upload through the real UI
    await page.getByRole("button", { name: "Upload video" }).first().click();
    // The default is "On this device"; this test covers the server pipeline, so switch to it (see on-device.spec.ts).
    await page.getByRole("button", { name: /Upload to server/ }).click();
    await page.locator('label input[type="file"]').first().setInputFiles(FIXTURE);
    await page.getByLabel("Title").fill("Playwright speech talk");
    await page.getByRole("button", { name: "Upload & inspect" }).click();
    await expect(page.getByRole("heading", { name: "Upload complete" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/Playwright speech talk · 1280×720/)).toBeVisible();

    // ------------------------------------------------------------ process with live, real progress
    await page.getByRole("button", { name: "Process now" }).click();
    await expect(page).toHaveURL(/\/media\//);
    await expect(page.getByRole("heading", { level: 1, name: "Playwright speech talk" })).toBeVisible();
    const seen = new Set<string>();
    const deadline = Date.now() + 15 * 60_000;
    while (Date.now() < deadline) {
      const text = await page.locator("main").innerText();
      for (const label of ["Preview proxy", "Extract audio", "Transcrib", "Scene detection", "Ranking"]) if (text.includes(label)) seen.add(label);
      const live = await page.locator("[aria-live=polite]").allInnerTexts();
      for (const l of live) if (/Transcrib|Encoding|Scanning|Extracting|Ranking/.test(l)) seen.add(l.slice(0, 18));
      if (await page.getByText("Ready", { exact: true }).first().isVisible().catch(() => false)) break;
      await page.waitForTimeout(2500);
    }
    await expect(page.getByText("Ready", { exact: true }).first()).toBeVisible();
    expect(seen.size, `pipeline stages observed live: ${[...seen].join(", ")}`).toBeGreaterThanOrEqual(3);

    // transcript is real and matches the spoken words (topic words from the synthetic script)
    await page.getByRole("tab", { name: /Transcript/ }).click();
    // engine names and the fingerprint are tucked away, not gone
    await expect(page.getByText("faster-whisper:", { exact: false })).toBeHidden();
    await page.getByText("Technical details").click();
    await expect(page.getByText(/^faster-whisper:/)).toBeVisible();
    await expect(page.getByText("SHA-256")).toBeVisible();
    const transcriptText = (await page.locator("main").innerText()).toLowerCase();
    expect(transcriptText).toMatch(/interest|savings|budget|telescope|galaxy|invest|debt|retirement|star/);
    // the transcript's buttons wrap on a phone instead of pushing the page sideways
    const desktop = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await page.setViewportSize(desktop);

    // ------------------------------------------------------------ AI moments with reasons
    await page.getByRole("tab", { name: /Suggested moments/ }).click();
    await expect(page.getByText("AI semantic").first()).toBeVisible();
    const before = await page.getByRole("button", { name: "Edit clip" }).count();
    expect(before).toBeGreaterThanOrEqual(2);

    // ask for a part of the video in plain words: a time range with an edit ("cut the later half")
    await page.getByLabel("Describe the part you want").fill("from 0:20 to 0:50, cut the later half");
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await expect(page.getByTestId("ask-result")).toContainText("0:20–0:50");
    await expect(page.getByTestId("ask-result")).toContainText("first half");
    await expect(page.getByRole("button", { name: "Edit clip" })).toHaveCount(before + 1);
    await page.getByRole("button", { name: "Preview" }).first().click(); // plays the moment in the real <video>
    // Playwright's bundled Chromium has no H.264 decoder, so frames can't be decoded here (readyState stays at 1). What we can
    // verify: the real proxy stream loaded (metadata + true duration) and the player seeked to the moment's start.
    await page.waitForFunction(
      () => {
        const v = document.querySelector("video");
        return !!v && v.readyState >= 1 && v.duration > 60 && v.currentTime > 1;
      },
      undefined,
      { timeout: 30_000 },
    );
    await page.getByRole("button", { name: "Edit clip" }).first().click();

    // ------------------------------------------------------------ editor: captions, trim, reframe, render
    await expect(page).toHaveURL(/\/editor\//);
    await expect(page.locator("#clip-title")).toBeVisible();
    // no editor section is cut off at the edge, on a desktop or a phone
    const cutOff = () =>
      page.getByRole("navigation", { name: "Editor sections" }).evaluate((nav) => [...nav.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().right > nav.getBoundingClientRect().right + 1).map((b) => b.textContent));
    expect(await cutOff()).toEqual([]);
    const wide = page.viewportSize()!;
    await page.setViewportSize({ width: 360, height: 780 });
    await expect.poll(cutOff).toEqual([]);
    // a section tab lands its section just under the tabs, neither behind them nor far below, and lights up.
    // Reloaded first: a phone opens the page at this width, and the editor decides how to follow sections as it loads.
    await page.reload();
    await expect(page.locator("#clip-title")).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Editor sections" });
    await nav.getByRole("button", { name: "Captions" }).click();
    const gap = async () => (await page.locator("#insp-captions").boundingBox())!.y - ((await nav.boundingBox())!.y + (await nav.boundingBox())!.height);
    await expect.poll(async () => Math.round(await gap())).toBeLessThanOrEqual(40);
    expect(await gap()).toBeGreaterThanOrEqual(0);
    await expect(nav.getByRole("button", { name: "Captions" })).toHaveAttribute("aria-current", "true");
    await page.screenshot({ path: "test-results/editor-rail-360.png" });

    await page.setViewportSize(wide);
    // every platform tab points at a panel that exists, so screen readers can follow it
    await expect(page.getByRole("tab", { name: "TikTok" })).toBeAttached();
    expect((await new AxeBuilder({ page }).withRules(["aria-valid-attr-value"]).analyze()).violations).toEqual([]);
    expect(await page.getByRole("tab", { includeHidden: true }).evaluateAll((tabs) => tabs.filter((t) => !document.getElementById(t.getAttribute("aria-controls") ?? "")).map((t) => t.textContent))).toEqual([]);
    await expect(page.getByRole("heading", { name: /^Subtitles\s*Auto/ })).toBeVisible();
    const first = page.getByLabel("Caption text 1", { exact: true });
    await expect(first).toBeVisible();
    await first.fill("PLAYWRIGHT EDITED CAPTION");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Captions saved")).toBeVisible();
    await expect(page.getByText("Edited", { exact: true })).toBeVisible();

    // tidy the cut: it must end on a whole sentence and must not throw away the caption edit made above
    await page.getByRole("button", { name: "Tidy cut" }).click();
    await expect(page.getByText(/Cut tidied/)).toBeVisible();
    const texts = await page.getByLabel(/^Caption text \d+$/).evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
    expect(texts, "the owner's caption edit survives a tidy cut").toContain("PLAYWRIGHT EDITED CAPTION");

    // look for the speaker: the test video shows no people, so the crop either stays steady or follows the action, and says so
    await page.getByRole("button", { name: /Find the speaker|Look again/ }).click();
    await expect(page.getByTestId("framing-status")).toContainText(/No speaker on screen|steady|main action|stays in one place|Following the main action/);

    await page.getByLabel("Trim start").focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await page.getByRole("radio", { name: /1:1/ }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /Source frame/ }).click();
    await expect(page.locator("video")).toBeVisible();

    // This test covers the server render (a downloadable file on the server); on-device rendering has its own spec.
    await page.getByRole("combobox", { name: /Render on/ }).click();
    await page.getByRole("option", { name: "The server" }).click();
    await page.getByRole("button", { name: "Render export" }).click();
    await expect(page.getByText("Ready", { exact: true }).first()).toBeVisible({ timeout: 4 * 60_000 });

    // ------------------------------------------------------------ download and verify the MP4
    const link = page.getByRole("link", { name: "Download", exact: true }).first();
    const href = (await link.getAttribute("href"))!;
    const exportId = href.split("/").filter(Boolean).at(-2)!;
    const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
    const out = path.join(os.tmpdir(), `pw-${Date.now()}.mp4`);
    await download.saveAs(out);
    const info = probeMp4(out);
    expect([info.width, info.height], "square 1:1 export").toEqual([1080, 1080]);
    expect(info.duration).toBeGreaterThan(8);
    expect(info.duration).toBeLessThan(60);
    expect(info.hasAudio).toBe(true);
    fs.rmSync(out, { force: true });

    // ------------------------------------------------------------ the export is listed, and is private to this account
    await page.getByRole("link", { name: "Exports" }).first().click();
    await expect(page).toHaveURL(/\/exports/);
    await expect(page.getByRole("link", { name: /Download MP4/ }).first()).toBeVisible();
    const anonymous = await request.get(`/api/exports/${exportId}/download`);
    expect(anonymous.status()).toBe(401); // a fresh request context has no session cookie
  });
});
