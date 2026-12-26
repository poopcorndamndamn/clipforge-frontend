// Speech-to-text worker. Runs Whisper (transformers.js + ONNX Runtime) on the visitor's own GPU through WebGPU and
// falls back to WebAssembly on the CPU. Audio never leaves the device: only the model weights are downloaded.
// Plain JavaScript on purpose: it is served as a static file, outside the app bundler.
//
// Protocol (main -> worker)  { type: "load", model, revision: 40-character commit hash, device: "webgpu" | "wasm" }
//                            { type: "transcribe", id, audio: Float32Array (16 kHz mono), language: string | null }
// Protocol (worker -> main)  { type: "progress", file, loaded, total }   model download
//                            { type: "ready", device }
//                            { type: "result", id, chunks: [{ start, end, text }] }
//                            { type: "error", id?, message }

let transcriber = null;
let lib = null;

async function load(model, revision, device) {
  // The page pins every model to an exact commit; refuse to run on an unpinned branch name.
  if (typeof revision !== "string" || !/^[0-9a-f]{40}$/.test(revision)) throw new Error("The speech model was not pinned to a fixed version.");
  lib = await import("/vendor/transformers.min.js");
  const { pipeline, env } = lib;
  env.allowLocalModels = false;
  env.useBrowserCache = true; // weights are cached after the first visit
  env.backends.onnx.wasm.wasmPaths = "/vendor/";
  // One WASM thread per worker: threaded WebAssembly needs cross-origin isolation and stalled in testing, so speed comes
  // from running several workers side by side instead (see WhisperPool).
  env.backends.onnx.wasm.numThreads = 1;
  // Laptops with two GPUs: ask for the fast one instead of the power-saving one.
  if (env.backends.onnx.webgpu) env.backends.onnx.webgpu.powerPreference = "high-performance";
  const progress_callback = (p) => {
    if (p && p.status === "progress") self.postMessage({ type: "progress", file: p.file, loaded: p.loaded, total: p.total });
  };
  const options =
    device === "webgpu"
      ? { device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" }, revision, progress_callback }
      : { device: "wasm", dtype: "q8", revision, progress_callback };
  transcriber = await pipeline("automatic-speech-recognition", model, options);
  self.postMessage({ type: "ready", device });
}

async function transcribe(id, audio, language, words) {
  const out = await transcriber(audio, {
    return_timestamps: words ? "word" : true,
    chunk_length_s: 30,
    stride_length_s: 5,
    language: language || undefined,
    task: "transcribe",
  });
  const chunks = (out.chunks || [])
    .map((c) => ({ start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? c.timestamp[0] ?? 0, text: (c.text || "").trim() }))
    .filter((c) => c.text);
  // A chunk with no end time is the last one of the block; give it a plausible end.
  chunks.forEach((c, i) => {
    if (!(c.end > c.start)) c.end = i + 1 < chunks.length ? chunks[i + 1].start : audio.length / 16000;
  });
  self.postMessage({ type: "result", id, chunks });
}

self.onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === "load") await load(msg.model, msg.revision, msg.device);
    else if (msg.type === "transcribe") await transcribe(msg.id, msg.audio, msg.language, msg.words === true);
  } catch (err) {
    self.postMessage({ type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
