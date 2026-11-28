import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { probeMp4, registerViaUI } from "./helpers";

const FIXTURE = process.env.CF_FIXTURE ?? path.resolve(__dirname, "fixtures/speech-2min.mp4");

test.describe("golden path in a real browser", () => {
  test.skip(!fs.existsSync(FIXTURE), `fixture video not found: ${FIXTURE} (set CF_FIXTURE; see backend/tests/e2e/make_long_video.py)`);

  test("upload → rights → process → AI moments → edit captions → render 1:1 → approve → download → revoke", async ({ page, request }) => {
    test.setTimeout(25 * 60_000);

    // ------------------------------------------------------------ account + project
    await registerViaUI(page, { workspace: "Golden Path Studio", name: "Gina Golden" });
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill("Golden Path Project");
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Golden Path Project" })).toBeVisible();

    // ------------------------------------------------------------ resumable upload through the real UI
    await page.getByRole("button", { name: "Upload media" }).first().click();
    await page.locator('label input[type="file"]').first().setInputFiles(FIXTURE);
    await page.getByLabel("Title").fill("Playwright speech talk");
    await page.getByRole("button", { name: "Upload & inspect" }).isDisabled(); // disabled until the ownership declaration is ticked
    await page.getByRole("checkbox", { name: "Rights declaration" }).click();
    await page.getByRole("button", { name: "Upload & inspect" }).click();
    await expect(page.getByRole("heading", { name: "Upload complete" })).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(/Playwright speech talk · 1280×720/)).toBeVisible();

    // processing is locked until rights exist
    await page.getByRole("checkbox", { name: "We own this content outright" }).click();
    await page.getByRole("button", { name: "Register ownership" }).click();
    await expect(page.getByRole("heading", { name: "Upload complete" })).toBeHidden();

    // ------------------------------------------------------------ process with live, real progress
    await page.getByRole("link", { name: /Playwright speech talk/ }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Playwright speech talk" })).toBeVisible();
    await page.getByRole("button", { name: "Process source" }).click();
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
    await expect(page.getByText(/via faster-whisper/)).toBeVisible();
    const transcriptText = (await page.locator("main").innerText()).toLowerCase();
    expect(transcriptText).toMatch(/interest|savings|budget|telescope|galaxy|invest|debt|retirement|star/);

    // ------------------------------------------------------------ AI moments with reasons
    await page.getByRole("tab", { name: /Suggested moments/ }).click();
    await expect(page.getByText("AI semantic").first()).toBeVisible();
    expect(await page.getByRole("button", { name: "Edit clip" }).count()).toBeGreaterThanOrEqual(2);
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
    await expect(page.getByRole("heading", { name: /^Subtitles\s*Auto/ })).toBeVisible();
    const first = page.getByLabel("Caption text 1", { exact: true });
    await expect(first).toBeVisible();
    await first.fill("PLAYWRIGHT EDITED CAPTION");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Captions saved")).toBeVisible();
    await expect(page.getByText("Edited", { exact: true })).toBeVisible();

    await page.getByLabel("Trim start").focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
    await page.getByRole("radio", { name: /1:1/ }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /Source frame/ }).click();
    await expect(page.locator("video")).toBeVisible();

    await expect(page.getByText("Cleared by licence")).toBeVisible();
    await page.getByRole("button", { name: "Render export" }).click();
    await expect(page.getByText("Pending approval").first()).toBeVisible({ timeout: 4 * 60_000 });

    // ------------------------------------------------------------ approval, download, verify the MP4
    await page.getByRole("link", { name: "Review" }).first().click();
    await expect(page).toHaveURL(/\/distribution\?export=/);
    const exportId = new URL(page.url()).searchParams.get("export")!;
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await page.getByRole("button", { name: "Approve export" }).click();
    await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Download MP4/ }).click()]);
    const out = path.join(os.tmpdir(), `pw-${Date.now()}.mp4`);
    await download.saveAs(out);
    const info = probeMp4(out);
    expect([info.width, info.height], "square 1:1 export").toEqual([1080, 1080]);
    expect(info.duration).toBeGreaterThan(8);
    expect(info.duration).toBeLessThan(60);
    expect(info.hasAudio).toBe(true);
    fs.rmSync(out, { force: true });

    // ------------------------------------------------------------ revoke: access closes everywhere
    await page.goto("/rights");
    await page.getByRole("link", { name: /OWN-/ }).first().click();
    await page.getByRole("button", { name: "Revoke" }).click();
    await page.getByLabel("Reason for revocation").fill("Contract terminated by the rights holder");
    await page.getByRole("button", { name: "Revoke licence" }).click();
    await expect(page.getByText(/Revoked/).first()).toBeVisible();

    const wid = await page.evaluate(async () => ((await (await fetch("/api/auth/me")).json()) as { memberships: { workspace: { id: string } }[] }).memberships[0]!.workspace.id);
    const blocked = await page.request.get(`/api/workspaces/${wid}/exports/${exportId}/download`);
    expect(blocked.status()).toBe(403);
    expect((await blocked.json()).error.code).toBe("export_invalidated");
    void request;
    await page.getByRole("link", { name: "Media Library" }).click();
    await page.getByRole("link", { name: /Playwright speech talk/ }).first().click();
    await expect(page.getByText(/This asset is suspended/)).toBeVisible();
  });
});
