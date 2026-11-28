import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { STRONG, registerViaUI, uniqueEmail } from "./helpers";

test.describe("accounts and team", () => {
  test("registration enforces the password policy, then lands in the app", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Workspace name").fill("Policy Studio");
    await page.getByLabel("Your name").fill("Policy Tester");
    await page.getByLabel("Work email").fill(uniqueEmail("policy"));
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/too common/i);
    await page.getByLabel("Password", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pat".slice(0, 0) + "Policy");
    // unconfirmed email is called out
    await expect(page.getByText("Confirm your email address")).toBeVisible();
  });

  test("sign out, wrong password, sign in, protected routes redirect", async ({ page, context }) => {
    const email = await registerViaUI(page);
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/projects");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("not-the-right-one-1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText("Incorrect email or password");
    await page.getByLabel("Password", { exact: true }).fill(STRONG);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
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

  test("invite a teammate, accept in a fresh browser, and role limits apply", async ({ page, browser }) => {
    await registerViaUI(page, { workspace: "Invite Studio" });
    await page.goto("/team");
    await page.getByRole("button", { name: "Invite member" }).click();
    const invitee = uniqueEmail("viewer");
    await page.getByLabel("Email").fill(invitee);
    await page.locator("#m-role").click();
    await page.getByRole("option", { name: "Viewer" }).click();
    await page.getByRole("button", { name: "Create invitation" }).click();
    await expect(page.getByText("Email delivery isn't configured")).toBeVisible(); // honest: no SMTP in this test environment
    const link = (await page.locator("code").filter({ hasText: "/invite/" }).textContent())!.trim();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText("Pending invitations")).toBeVisible();

    const ctx = await browser.newContext();
    const guest = await ctx.newPage();
    await guest.goto(link.replace(/^https?:\/\/[^/]+/, ""));
    await expect(guest.getByRole("heading", { level: 1 })).toContainText("Join Invite Studio");
    await guest.getByLabel("Your name").fill("Vee Viewer");
    await guest.getByLabel("Choose a password").fill("Orchid-Lantern-Basalt-31");
    await guest.getByRole("button", { name: /Create account/ }).click();
    await expect(guest).toHaveURL(/\/dashboard/);
    await expect(guest.getByRole("button", { name: "New project" })).toHaveCount(0); // viewers can't create projects
    await guest.goto("/team");
    await expect(guest.getByRole("button", { name: "Invite member" })).toHaveCount(0);
    // the link is single-use
    const again = await ctx.newPage();
    await again.goto(link.replace(/^https?:\/\/[^/]+/, ""));
    await expect(again.getByText("invalid, expired or was already used")).toBeVisible();
    await ctx.close();
  });

  test("workspace switching never leaks data between workspaces", async ({ page }) => {
    await registerViaUI(page, { workspace: "Alpha Studio" });
    await page.goto("/projects");
    await page.getByRole("button", { name: "New project" }).first().click();
    await page.getByLabel("Project name").fill("Alpha Secret Project");
    await page.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Alpha Secret Project" })).toBeVisible();
    await page.getByRole("button", { name: "Switch workspace" }).click();
    await page.getByRole("menuitem", { name: "Create workspace" }).click();
    await page.getByLabel("Workspace name").fill("Beta Studio");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByRole("button", { name: "Switch workspace" })).toContainText("Beta Studio");
    await page.goto("/projects");
    await expect(page.getByText("No projects yet")).toBeVisible();
    await expect(page.getByText("Alpha Secret Project")).toHaveCount(0);
  });

  test("dashboard and settings have no serious accessibility violations", async ({ page }) => {
    await registerViaUI(page);
    for (const route of ["/dashboard", "/projects", "/settings", "/team"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${route} ${v.id}: ${v.help} :: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 140)).join(" | ")}`)).toEqual([]);
    }
  });
});
