import { expect, test } from "@playwright/test";

test("a saved style restores the selected layout and survives reload", async ({ page }) => {
  const login = await page.request.post("/api/auth/login", {
    data: { email: "style-fixture@example.com", password: process.env.PW_STYLE_PASSWORD },
  });
  expect(login.ok(), "Sign in as the isolated preset fixture").toBeTruthy();
  const post = async (path: string, data: object) => {
    const response = await page.request.post("/api" + path, { data, headers: { "Sec-Fetch-Site": "same-origin" } });
    expect(response.ok(), path + " returned " + response.status()).toBeTruthy();
    return response.json();
  };
  const project = await post("/projects", { name: "Podcast" });
  const asset = await post("/projects/" + project.id + "/media/local", {
    title: "Studio", filename: "studio.mp4", duration_s: 60, width: 1920, height: 1080,
    fps: 30, video_codec: "avc", audio_codec: "aac", has_audio: true, size_bytes: 9000000,
  });
  await post("/media/" + asset.id + "/local-analysis", {
    engine: "fixture", segments: [{ start_s: 1, end_s: 5, text: "Here is how we record the show." }],
  });
  const clip = await post("/clips", { asset_id: asset.id, title: "Intro", start_s: 0, end_s: 15 });
  await page.goto("/editor/" + clip.id);
  const select = async (name: RegExp, mode: string) => {
    const saved = page.waitForResponse(r => r.url().endsWith("/api/clips/" + clip.id) && r.request().method() === "PATCH");
    await page.getByRole("radio", { name }).click();
    expect((await (await saved).json()).reframe_mode).toBe(mode);
  };
  await select(/^Stacked/, "stack");
  const input = page.getByPlaceholder("Name, for example Late night");
  await input.fill("Studio split");
  await input.press("Enter");
  const apply = page.getByRole("button", { name: "Apply Studio split to this clip" });
  await expect(apply).toBeVisible();
  await select(/^Picture in picture/, "pip");
  await apply.click();
  const stacked = page.getByRole("radio", { name: /^Stacked/ });
  await expect(stacked).toBeChecked();
  await page.reload();
  await expect(stacked).toBeChecked();

  // A key handled by the layout picker must not also seek the video.
  await stacked.focus();
  const start = await page.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime);
  await stacked.press("ArrowRight");
  const pip = page.getByRole("radio", { name: /^Picture in picture/ });
  await expect(pip).toBeFocused();
  await expect(stacked).toBeChecked();
  await pip.press("Space");
  await expect(page.getByRole("radio", { name: /^Picture in picture/ })).toBeChecked();
  expect(await page.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime)).toBe(start);
  const scope = page.getByLabel("Apply within");
  await scope.selectOption("project");
  await expect(page.getByRole("checkbox", { name: "Only clips that are still drafts" })).toBeChecked();
  await page.getByRole("combobox", { name: "Style", exact: true }).selectOption({ label: "Studio split" });
  await page.getByRole("button", { name: "Apply to draft clips in this project" }).click();
  const completed = page.waitForResponse(r => r.url().endsWith("/projects/" + project.id + "/apply-preset"));
  await page.getByRole("button", { name: "Apply across project" }).click();
  const response = await completed;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({ only_drafts: true });
  await expect(stacked).toBeChecked();
});
