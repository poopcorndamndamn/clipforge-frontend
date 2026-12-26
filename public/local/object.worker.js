// Object finder worker. Runs a small object detector (YOLOS-tiny, Apache-2.0, trained on the 80 everyday things of the COCO set:
// people, cars, bikes, dogs, phones, laptops and so on) with transformers.js + ONNX Runtime on the CPU, on the visitor's own
// device. Frames and the video never leave it: only the model weights are downloaded (once, then cached by the browser) and only
// numbers go back to the page. These boxes tell the clip framer where the people and things are, even when no face is visible.
// Plain JavaScript on purpose: it is served as a static file, outside the app bundler.
//
// Protocol (main -> worker)  { type: "load" }
//                            { type: "detect", id, rgba: ArrayBuffer (w*h*4), w, h }
// Protocol (worker -> main)  { type: "progress", file, loaded, total }
//                            { type: "ready" }
//                            { type: "objects", id, objects: [[label, score, x, y, w, h], ...] }   x, y, w, h are fractions of the frame
//                            { type: "error", id?, message }

const MODEL = "Xenova/yolos-tiny";
// Pinned to an exact commit so an upstream change (or removal) of the model cannot silently change results. Bump on purpose.
const REVISION = "4c9a10a995f309a4183e74e0f5e9963418e7462d";
const THRESHOLD = 0.55; // below this the detector is guessing; a wrong box would pull the camera to nothing
let lib = null;
let detector = null;

async function load() {
  lib = await import("/vendor/transformers.min.js");
  const { env, pipeline } = lib;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = "/vendor/";
  env.backends.onnx.wasm.numThreads = 1;
  const progress_callback = (p) => {
    if (p && p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
  };
  detector = await pipeline("object-detection", MODEL, { device: "wasm", dtype: "q8", revision: REVISION, progress_callback });
  self.postMessage({ type: "ready" });
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === "load") return await load();
    if (m.type === "detect") {
      const image = new lib.RawImage(new Uint8ClampedArray(m.rgba), m.w, m.h, 4).rgb();
      const found = await detector(image, { threshold: THRESHOLD, percentage: true });
      const objects = found.map((d) => {
        const b = d.box;
        // `percentage: true` gives fractions; fall back to pixels if a library version returns those instead
        const fx = b.xmax <= 1.5 ? 1 : m.w;
        const fy = b.ymax <= 1.5 ? 1 : m.h;
        const x = Math.max(0, b.xmin / fx);
        const y = Math.max(0, b.ymin / fy);
        const w = Math.min(1, b.xmax / fx) - x;
        const h = Math.min(1, b.ymax / fy) - y;
        return [d.label, Math.round(d.score * 1000) / 1000, x, y, w, h];
      });
      self.postMessage({ type: "objects", id: m.id, objects });
    }
  } catch (err) {
    self.postMessage({ type: "error", id: m.id, message: String((err && err.message) || err) });
  }
};
