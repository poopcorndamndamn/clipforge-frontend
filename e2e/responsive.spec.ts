import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";

// Measured against the device width: on a phone window.innerWidth grows along with a page that is too wide, and would hide it.
const sideways = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize()!.width;

// Runs under the "mobile" project (Pixel 7 viewport). Verifies the layouts reflow instead of overflowing.
test.describe("responsive layout (phone viewport)", () => {
  test("public pages fit the screen and the menu works", async ({ page }) => {
    for (const route of ["/", "/security", "/contact", "/login", "/register"]) {
      await page.goto(route);
      const overflow = await sideways(page);
      expect(overflow, `${route} horizontally overflows by ${overflow}px`).toBeLessThanOrEqual(1);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
    await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Security" }).click();
    await expect(page).toHaveURL(/\/security/);
  });

  test("app screens fit the screen and navigation opens as a drawer", async ({ page }) => {
    await registerViaUI(page);
    for (const route of ["/dashboard", "/projects", "/media", "/exports", "/settings", "/editor"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const overflow = await sideways(page);
      expect(overflow, `${route} horizontally overflows by ${overflow}px`).toBeLessThanOrEqual(1);
    }
    const made = await page.request.post("/api/projects", { data: { name: "A project with a fairly long name for a phone screen" } });
    await page.goto(`/projects/${((await made.json()) as { id: string }).id}`);
    await page.waitForLoadState("networkidle");
    expect(await sideways(page), "the project page fits a phone").toBeLessThanOrEqual(1);
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
    await page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Exports" }).click();
    await expect(page).toHaveURL(/\/exports/);
  });
});
