import { expect, test, type Page } from "@playwright/test";

// The install box for the YouTube download helper. The real helper is never touched: its address is answered by the test.
const LINK = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

/** Plays the helper's part. `running` can be flipped during a test; `asked` lists everything but the hello check. */
async function fakeHelper(page: Page) {
  const state = { running: false, asked: [] as string[] };
  await page.route("http://127.0.0.1:47831/**", async (route) => {
    if (!state.running) return route.abort("connectionrefused");
    const url = new URL(route.request().url());
    const headers = { "Access-Control-Allow-Origin": new URL(page.url()).origin, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/hello") return route.fulfill({ headers, json: { app: "clipforge-helper", version: 1 } });
    state.asked.push(url.pathname);
    return route.fulfill({ status: 400, headers, json: { error: { code: "test_stop", message: "The test stops the download here." } } });
  });
  return state;
}

/** Link imports the page asked our server to do. */
function serverImports(page: Page) {
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/projects\/[^/]+\/imports$/.test(new URL(r.url()).pathname)) sent.push(r.url());
  });
  return sent;
}

/** The pre-made test account (see playwright.config.ts): new sign-ups count towards the real limit the other specs share. */
async function signIn(page: Page, projectName: string) {
  const login = await page.request.post("/api/auth/login", { data: { email: "style-fixture@example.com", password: process.env.PW_STYLE_PASSWORD } });
  expect(login.ok(), "sign in as the pre-made test account").toBe(true);
  const made = await page.request.post("/api/projects", { data: { name: projectName }, headers: { "Sec-Fetch-Site": "same-origin" } });
  expect(made.ok()).toBe(true);
}

const paste = (page: Page, text: string) =>
  page.evaluate((value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);

test("a pasted YouTube link offers the helper, sends nothing to the server, and continues once the helper answers", async ({ page }) => {
  const helper = await fakeHelper(page);
  const imports = serverImports(page);
  await signIn(page, "Helper box");
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");

  await paste(page, LINK);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Install the download helper to import this video" })).toBeVisible();
  const download = dialog.getByRole("link", { name: "Download the helper" });
  await expect(download).toHaveAttribute("href", "/downloads/hilitr-youtube-helper.zip");
  expect((await page.request.get("/downloads/hilitr-youtube-helper.zip")).status()).toBe(200);
  await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Try with our server anyway" })).toBeEnabled();

  const saved = page.waitForEvent("download");
  await download.click();
  await (await saved).cancel();
  await expect(dialog.getByText("Waiting for the helper.")).toBeVisible();

  helper.running = true;
  await expect.poll(() => helper.asked, { timeout: 20_000 }).toContainEqual(expect.stringMatching(/download/));
  expect(imports, "nothing was sent to the server's YouTube import").toEqual([]);
});

test("the box also notices a helper installed without using its Download button, and does not import by itself", async ({ page }) => {
  const helper = await fakeHelper(page);
  const imports = serverImports(page);
  await signIn(page, "Helper later");
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");

  await paste(page, LINK);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Download the helper" })).toBeVisible();
  helper.running = true;
  await expect(dialog.getByRole("button", { name: "Import", exact: true })).toBeEnabled({ timeout: 20_000 });
  expect(helper.asked, "no download started without the person asking").toEqual([]);
  expect(imports).toEqual([]);
});
