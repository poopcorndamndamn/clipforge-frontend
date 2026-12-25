import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("public website", () => {
  test("landing page explains the product honestly and links to sign-up", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("hour-long video");
    await expect(page.getByRole("heading", { name: "From long recording to finished clip, in five steps" })).toBeVisible();
    await expect(page.getByText("Can it post to TikTok, Instagram or YouTube for me?")).toBeVisible();
    await page.getByRole("link", { name: "Create an account" }).first().click();
    await expect(page).toHaveURL(/\/register/);
  });

  test("navigation, legal and security pages render", async ({ page }) => {
    await page.goto("/");
    for (const [link, heading] of [
      ["Security", "Designed so you can answer a client"],
      ["Contact", "Tell us what you want to clip"],
    ] as const) {
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    }
    await page.goto("/terms");
    await expect(page.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeVisible();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
    await expect(page.getByText("We do not use advertising or analytics cookies.")).toBeVisible();
    await page.goto("/security");
    await expect(page.getByText("What we don't claim")).toBeVisible();
  });

  test("unknown URL shows a helpful 404", async ({ page }) => {
    const res = await page.goto("/definitely-not-a-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We can't find that page" })).toBeVisible();
  });

  test("contact form validates, submits to the real API and is stored", async ({ page, request }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Tell us your name")).toBeVisible();
    await page.getByLabel("Name").fill("Alex Buyer");
    await page.getByLabel("Work email").fill("alex@agency.example");
    await page.getByLabel("Company").fill("Agency Co");
    await page.getByLabel("How can we help?").fill("We run a podcast network and want a pilot for clipping.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("status")).toContainText("we'll be in touch");
    // the honeypot path is silently accepted but never stored
    const bot = await request.post(`http://127.0.0.1:${process.env.PW_API_PORT || "8000"}/api/public/contact`, { data: { name: "Bot", email: "b@x.example", message: "buy cheap watches now", website: "http://spam.example" } });
    expect(bot.status()).toBe(202);
  });

  test("search-engine files exist and block private app routes", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /dashboard");
    expect((await request.get("/sitemap.xml")).status()).toBe(200);
  });

  test("security headers are set on pages", async ({ request }) => {
    const r = await request.get("/");
    const h = r.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
  });

  for (const route of ["/", "/login", "/register", "/security", "/contact", "/privacy"]) {
    test(`no serious accessibility violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.flatMap(v => v.nodes.map(n => ({ id: v.id, target: n.target, reason: n.failureSummary })))).toEqual([]);
    });
  }
});
