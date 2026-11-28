import { spawnSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";

export const STRONG = "Granite-Falcon-Meadow-17";
let counter = 0;
export const uniqueEmail = (tag: string) => `${tag}.${Date.now().toString(36)}${counter++}@example.com`;

export async function registerViaUI(page: Page, opts: { name?: string; email?: string; workspace?: string; password?: string } = {}) {
  const email = opts.email ?? uniqueEmail("user");
  await page.goto("/register");
  await page.getByLabel("Workspace name").fill(opts.workspace ?? "Playwright Studio");
  await page.getByLabel("Your name").fill(opts.name ?? "Pat Tester");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(opts.password ?? STRONG);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  return email;
}

/** Width/height/duration of an MP4 by parsing `ffmpeg -i` (no ffprobe needed). */
export function probeMp4(file: string): { width: number; height: number; duration: number; hasAudio: boolean } {
  const ff = process.env.CF_FFMPEG ?? "ffmpeg";
  const r = spawnSync(ff, ["-hide_banner", "-i", file], { encoding: "utf8" });
  const err = r.stderr || "";
  const dur = err.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/);
  const res = err.match(/Video:.*?[, ](\d{2,5})x(\d{2,5})[, \[]/);
  if (!dur || !res) throw new Error(`could not probe ${file}: ${err.slice(-300)}`);
  return { width: +res[1]!, height: +res[2]!, duration: +dur[1]! * 3600 + +dur[2]! * 60 + parseFloat(dur[3]!), hasAudio: /Audio:/.test(err) };
}
