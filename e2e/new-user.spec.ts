import { expect, test } from "@playwright/test";
import { registerViaUI } from "./helpers";

test.describe("what a new user sees when something goes wrong", () => {
  test("a missing project, video or clip offers a way back, not a pointless retry", async ({ page }) => {
    await registerViaUI(page);
    for (const [url, title, back, list] of [
      ["/projects/does-not-exist", "Project unavailable", "Back to projects", /\/projects$/],
      ["/media/does-not-exist", "Media unavailable", "Back to the media library", /\/media$/],
      ["/editor/does-not-exist", "Clip unavailable", "Back to your clips", /\/editor$/],
    ] as const) {
      await page.goto(url);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
      await expect(page.getByRole("navigation", { name: /breadcrumb/i }).getByText("Not found")).toBeVisible();
      await page.getByRole("link", { name: back }).click();
      await expect(page).toHaveURL(list);
    }
  });

  test("the upload box explains a bad link and shows a wrong-file error where it can be seen", async ({ page }) => {
    await registerViaUI(page);
    const made = await page.request.post("/api/projects", { data: { name: "First" } });
    await page.goto(`/projects/${((await made.json()) as { id: string }).id}`);
    await page.getByRole("button", { name: "Upload video" }).first().click();
    const link = page.getByLabel("Paste a YouTube or Google Drive link");
    await link.fill("my holiday video");
    await expect(page.getByText("That is not a link to one YouTube or Google Drive video.")).toBeVisible();
    await link.fill("");
    await expect(page.getByText("That is not a link to one YouTube or Google Drive video.")).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 700 });
    await page.getByRole("button", { name: /Upload to server/ }).click();
    await page.locator('label input[type="file"]').first().setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await expect(page.getByRole("alert").filter({ hasText: "Unsupported file type .txt" })).toBeInViewport();
  });

  test("the project list says what its numbers are on a phone, and a lost connection is explained plainly", async ({ page }) => {
    await registerViaUI(page);
    await page.request.post("/api/projects", { data: { name: "First" } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/projects");
    await expect(page.getByText("No client · 0 videos · 0 clips")).toBeVisible();

    await page.route("**/api/projects**", (r) => r.abort("connectionfailed"));
    await page.reload();
    await expect(page.getByText("Check your internet connection and try again.")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});
