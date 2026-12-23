import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { STRONG, registerViaUI, uniqueEmail } from "./helpers";

test.describe("accounts", () => {
  test("registration enforces the password policy, then lands in the app", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Your name").fill("Policy Tester");
    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail("policy"));
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/too common/i);
    await page.getByLabel("Password", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Policy");
    // unconfirmed email is called out
    await expect(page.getByText("Confirm your email address")).toBeVisible();
  });

  test("sign out, wrong password, sign in, protected routes redirect", async ({ page, context }) => {
    const email = await registerViaUI(page);
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/projects");
    await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("next") === "/projects");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("not-the-right-one-1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText("Incorrect email or password");
    await page.getByLabel("Password", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL((url) => url.pathname === "/projects");
    // the session cookie is httpOnly: page JavaScript cannot read it
    expect(await page.evaluate(() => document.cookie)).not.toContain("cf_session");
    expect((await context.cookies()).find((c) => c.name === "cf_session")?.httpOnly).toBe(true);
  });

  test("forgot-password never reveals whether an account exists", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill("nobody-at-all@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("status")).toContainText("If an account exists");
  });

  test("change password in settings, wrong current password is refused", async ({ page }) => {
    await registerViaUI(page);
    await page.goto("/settings");
    await page.getByRole("tab", { name: /My account/ }).click();
    await page.getByLabel("Current password").fill("wrong-wrong-wrong");
    await page.getByLabel("New password").fill("Velvet-Harbor-Quill-204");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Your current password is incorrect")).toBeVisible();
    await page.getByLabel("Current password").fill(STRONG);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText(/Password changed/)).toBeVisible();
  });

  test("one user's projects are invisible to another user", async ({ page, browser }) => {
    await registerViaUI(page, { name: "Alpha Owner" });
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill("Alpha Secret Project");
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Alpha Secret Project" })).toBeVisible();
    const projectId = new URL(page.url()).pathname.split("/").pop()!;

    const other = await browser.newContext();
    const guest = await other.newPage();
    await registerViaUI(guest, { name: "Beta Owner" });
    await guest.goto("/projects");
    await expect(guest.getByText("No projects yet")).toBeVisible();
    await expect(guest.getByText("Alpha Secret Project")).toHaveCount(0);
    // asking for the other user's project by id looks exactly like asking for one that does not exist
    const direct = await guest.request.get(`/api/projects/${projectId}`);
    expect(direct.status()).toBe(404);
    const missing = await guest.request.get("/api/projects/00000000-0000-0000-0000-000000000000");
    expect(missing.status()).toBe(404);
    await other.close();
  });

  test("dashboard and settings have no serious accessibility violations", async ({ page }) => {
    await registerViaUI(page);
    for (const route of ["/dashboard", "/projects", "/exports", "/settings"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${route} ${v.id}: ${v.help} :: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 140)).join(" | ")}`)).toEqual([]);
    }
  });
});
