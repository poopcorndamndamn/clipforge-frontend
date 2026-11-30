// Copies the in-browser AI runtime (transformers.js with its bundled ONNX Runtime, plus the WebAssembly files it
// loads at run time) into public/vendor so the site serves them itself: no third-party CDN is contacted for code,
// and the page CSP can stay strict. Runs before `dev` and `build` (see package.json). Output is git-ignored.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "vendor");
mkdirSync(out, { recursive: true });

const files = [
  ["node_modules/@huggingface/transformers/dist/transformers.min.js", "transformers.min.js"],
  ["node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.mjs"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm", "ort-wasm-simd-threaded.jsep.wasm"],
  // CPU (plain WebAssembly) fallback uses the asyncify build.
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.mjs"],
  ["node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm", "ort-wasm-simd-threaded.asyncify.wasm"],
  // The face finder (speaker-following crop) runs a small model straight on ONNX Runtime's CPU build, with the same wasm.
  ["node_modules/onnxruntime-web/dist/ort.wasm.min.mjs", "ort.wasm.min.mjs"],
];

for (const [from, to] of files) {
  const src = join(root, from);
  if (!existsSync(src)) throw new Error(`Missing ${from}. Run npm install first.`);
  const dest = join(out, to);
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue;
  copyFileSync(src, dest);
  console.log(`vendor-local-ai: ${to} (${(statSync(dest).size / 1048576).toFixed(1)} MB)`);
}
