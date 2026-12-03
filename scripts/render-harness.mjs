// Renders a clip with the REAL on-device renderer (src/lib/local/render.ts) inside headless Chromium, outside the app.
// Usage: node scripts/render-harness.mjs <video> <job.json> <out.mp4>
// job.json is the `local_config` the API returns for a local export, plus { preset: {id,width,height,fps}, logo?: path }.
import { build } from "esbuild";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const [video, jobPath, out] = process.argv.slice(2);
if (!video || !jobPath || !out) {
  console.error("usage: node scripts/render-harness.mjs <video> <job.json> <out.mp4>");
  process.exit(2);
}
const tmp = process.env.CF_HARNESS_TMP || resolve(here, "..", ".harness");
mkdirSync(tmp, { recursive: true });
const bundle = resolve(tmp, "render.bundle.js");
await build({
  stdin: { contents: 'import { renderClip } from "./src/lib/local/render"; import { loadExtras } from "./src/lib/local/extras"; window.__renderClip = renderClip; window.__loadExtras = loadExtras;', resolveDir: resolve(here, ".."), loader: "ts" },
  bundle: true, format: "iife", outfile: bundle, platform: "browser", target: "es2022", logLevel: "error",
});
const job = JSON.parse(readFileSync(jobPath, "utf8"));
const js = readFileSync(bundle, "utf8");
const server = createServer((req, res) => {
  if (req.url === "/bundle.js") return void res.writeHead(200, { "content-type": "text/javascript" }).end(js);
  const m = /^\/api\/exports\/h\/extras\/([\w.-]+)$/.exec(req.url || "");
  if (m && job.extras_dir) {
    try {
      const data = readFileSync(resolve(job.extras_dir, m[1]));
      return void res.writeHead(200, { "content-type": m[1].endsWith(".wav") ? "audio/wav" : m[1].endsWith(".png") ? "image/png" : "image/jpeg" }).end(data);
    } catch {
      return void res.writeHead(404).end("");
    }
  }
  if (req.url === "/logo") return void res.writeHead(job.logo ? 200 : 404).end(job.logo ? readFileSync(job.logo) : "");
  res.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><input id="f" type="file"><script src="/bundle.js"></script>');
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--enable-features=PlatformHEVCEncoderSupport"] });
try {
  const page = await browser.newPage();
  page.on("console", (m) => console.log("[page]", m.text()));
  page.on("pageerror", (e) => console.error("[page error]", e.message));
  await page.goto(url);
  await page.setInputFiles("#f", video);
  const t0 = Date.now();
  const b64 = await page.evaluate(async (cfg) => {
    const file = document.getElementById("f").files[0];
    let logo = null;
    if (cfg.brand && cfg.brand.logo) {
      const r = await fetch("/logo");
      if (r.ok) logo = { image: await createImageBitmap(await r.blob()), corner: cfg.brand.logo_corner || "tr", size: cfg.brand.logo_size || 0.16 };
    }
    const extras = cfg.extras_plan ? await window.__loadExtras("h", cfg.extras_plan) : null;
    const outp = await window.__renderClip({
      src: { kind: "file", file }, preset: cfg.preset,
      start_s: cfg.start_s, end_s: cfg.end_s, reframe_mode: cfg.reframe_mode, focus_x: cfg.focus_x, focus_y: cfg.focus_y, zoom: cfg.zoom,
      track: (cfg.framing && cfg.framing.track) || null, cues: cfg.cues, subtitles: cfg.subtitles_enabled, subtitle_position: cfg.subtitle_position,
      subtitle_size: cfg.subtitle_size, layout: cfg.layout || [], title: cfg.title_overlay ? cfg.title : null,
      keep: cfg.keep || null, bleeps: cfg.bleeps || null, logo, extras, fileStem: "harness",
    });
    const buf = new Uint8Array(await outp.blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  }, job);
  writeFileSync(out, Buffer.from(b64, "base64"));
  console.log(`rendered ${out} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} finally {
  await browser.close();
  server.close();
}
