// Picture-understanding worker. Runs a small CLIP model (transformers.js + ONNX Runtime, on the CPU through WebAssembly) so the
// browser can tell which moments of a video LOOK like what the owner asked for ("clips full of cars"). Frames and the video
// never leave the device: only the model weights are downloaded, and only numbers go back to the page.
// Plain JavaScript on purpose: it is served as a static file, outside the app bundler.
//
// Protocol (main -> worker)  { type: "load" }
//                            { type: "text", id, texts: string[] }
//                            { type: "image", id, rgba: ArrayBuffer (224 x 224 x 4), w, h }
// Protocol (worker -> main)  { type: "progress", file, loaded, total }
//                            { type: "ready" }
//                            { type: "text", id, embeds: Float32Array (n * dim), dim }
//                            { type: "image", id, embed: Float32Array (dim) }
//                            { type: "error", id?, message }

const MODEL = "Xenova/clip-vit-base-patch32";
// Pinned to an exact commit so an upstream change (or removal) of the model cannot silently change results. Bump on purpose.
const REVISION = "6b7c523703ae26e39be4b03774966f8571c7f523";
let lib = null;
let tokenizer = null;
let textModel = null;
let processor = null;
let visionModel = null;

async function load() {
  lib = await import("/vendor/transformers.min.js");
  const { env, AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection } = lib;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = "/vendor/";
  env.backends.onnx.wasm.numThreads = 1;
  const progress_callback = (p) => {
    if (p && p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
  };
  const options = { device: "wasm", dtype: "q8", revision: REVISION, progress_callback };
  tokenizer = await AutoTokenizer.from_pretrained(MODEL, { revision: REVISION, progress_callback });
  textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL, options);
  processor = await AutoProcessor.from_pretrained(MODEL, { revision: REVISION, progress_callback });
  visionModel = await CLIPVisionModelWithProjection.from_pretrained(MODEL, options);
  self.postMessage({ type: "ready" });
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === "load") return await load();
    if (m.type === "text") {
      const inputs = tokenizer(m.texts, { padding: true, truncation: true });
      const { text_embeds } = await textModel(inputs);
      const embeds = new Float32Array(text_embeds.data);
      self.postMessage({ type: "text", id: m.id, embeds, dim: text_embeds.dims[1] }, [embeds.buffer]);
      return;
    }
    if (m.type === "image") {
      const image = new lib.RawImage(new Uint8ClampedArray(m.rgba), m.w, m.h, 4).rgb();
      const inputs = await processor(image);
      const { image_embeds } = await visionModel(inputs);
      const embed = new Float32Array(image_embeds.data);
      self.postMessage({ type: "image", id: m.id, embed }, [embed.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: "error", id: m.id, message: String((err && err.message) || err) });
  }
};
