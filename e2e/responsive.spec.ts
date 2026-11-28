import { expect, test } from "@playwright/test";
import { registerViaUI } from "./helpers";

// Runs under the "mobile" project (Pixel 7 viewport). Verifies the layouts reflow instead of overflowing.
test.describe("responsive layout (phone viewport)", () => {
  test("public pages fit the screen and the menu works", async ({ page }) => {
    for (const route of ["/", "/security", "/contact", "/login", "/register"]) {
      await page.goto(route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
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
    for (const route of ["/dashboard", "/projects", "/media", "/rights", "/distribution", "/analytics", "/team", "/settings", "/editor"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${route} horizontally overflows by ${overflow}px`).toBeLessThanOrEqual(1);
    }
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
    await page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Rights & Licences" }).click();
    await expect(page).toHaveURL(/\/rights/);
  });
});
