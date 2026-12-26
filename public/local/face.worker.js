// Face finder worker. Runs two small models with ONNX Runtime on the CPU, on the visitor's own device (frames are never
// uploaded): YuNet finds faces (230 KB), and Google's MediaPipe Face Landmarker (Apache-2.0, 4.9 MB) measures how open each
// person's mouth is. Together with the transcript this tells the server who is speaking, so the 9:16 crop can follow them.
// Plain JavaScript on purpose: it is served as a static file, outside the app bundler.
//
// Protocol (main -> worker)  { type: "load" }
//                            { type: "detect", id, rgba: ArrayBuffer (w*h*4), w, h }
// Protocol (worker -> main)  { type: "ready" }
//                            { type: "faces", id, faces: [[centreX, centreY, height, mouthOpening | null], ...] }   fractions of the frame
//                            { type: "error", id?, message }

const SIZE = 640; // YuNet takes a fixed 640 x 640 picture; the frame sits in its top-left corner, the rest is black
const STRIDES = [8, 16, 32];
const SCORE = 0.7;
const NMS_IOU = 0.3;
const MIN_FACE_H = 0.05; // smaller faces are not measured (too small for lips to be seen)
const LM_SIZE = 256;
const LM_CROP = 1.5; // the landmark model wants a crop 1.5 times the face box
const MIN_PRESENCE = 5; // below this the landmark model is not looking at a real face

let ort = null;
let faceNet = null;
let lipNet = null;
const blob = new Float32Array(3 * SIZE * SIZE);

async function load() {
  ort = await import("/vendor/ort.wasm.min.mjs");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: "/vendor/ort-wasm-simd-threaded.asyncify.mjs", wasm: "/vendor/ort-wasm-simd-threaded.asyncify.wasm" };
  const get = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download the face model ${url.split("/").pop()} (HTTP ${res.status}). Check your connection and try again.`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0) throw new Error(`The face model ${url.split("/").pop()} downloaded empty. Try again.`);
    return bytes;
  };
  const [face, lips] = await Promise.all([get("/local/face_detection_yunet_2023mar.onnx"), get("/local/face_landmarks_detector.onnx")]);
  faceNet = await ort.InferenceSession.create(face, { executionProviders: ["wasm"] });
  lipNet = await ort.InferenceSession.create(lips, { executionProviders: ["wasm"] });
  self.postMessage({ type: "ready" });
}

function iou(a, b) {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]);
  const y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a[2] * a[3] + b[2] * b[3] - inter + 1e-9);
}

/** The frame as a canvas, and a copy shrunk to fit YuNet's 640 px input. */
function prepare(rgba, w, h) {
  const full = new OffscreenCanvas(w, h);
  full.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  const k = Math.min(1, SIZE / Math.max(w, h));
  const dw = Math.max(1, Math.round(w * k));
  const dh = Math.max(1, Math.round(h * k));
  let small = full;
  if (k < 1) {
    small = new OffscreenCanvas(dw, dh);
    const g = small.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(full, 0, 0, dw, dh);
  }
  return { full, small, dw, dh };
}

async function findFaces(small, dw, dh) {
  const px = small.getContext("2d").getImageData(0, 0, dw, dh).data;
  // BGR order, 0..255, channels first (this is what the model was trained on)
  blob.fill(0);
  const plane = SIZE * SIZE;
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const s = (y * dw + x) * 4;
      const d = y * SIZE + x;
      blob[d] = px[s + 2];
      blob[plane + d] = px[s + 1];
      blob[2 * plane + d] = px[s];
    }
  }
  const out = await faceNet.run({ input: new ort.Tensor("float32", blob, [1, 3, SIZE, SIZE]) });
  const found = [];
  for (const stride of STRIDES) {
    const cols = SIZE / stride;
    const cls = out[`cls_${stride}`].data;
    const obj = out[`obj_${stride}`].data;
    const bb = out[`bbox_${stride}`].data;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(Math.min(Math.max(cls[i], 0), 1) * Math.min(Math.max(obj[i], 0), 1));
      if (score < SCORE) continue;
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = (c + bb[i * 4]) * stride;
      const cy = (r + bb[i * 4 + 1]) * stride;
      const bw = Math.exp(bb[i * 4 + 2]) * stride;
      const bh = Math.exp(bb[i * 4 + 3]) * stride;
      found.push({ box: [cx - bw / 2, cy - bh / 2, bw, bh], score });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const f of found) if (kept.every((k) => iou(k.box, f.box) < NMS_IOU)) kept.push(f);
  return kept.map((f) => f.box);
}

/** How open the mouth is (lip gap / mouth width) for a face box given in full-frame pixels, or null when it cannot be measured. */
async function mouthOpening(full, box) {
  const [x, y, bw, bh] = box;
  const side = Math.max(bw, bh) * LM_CROP;
  if (side < 24) return null;
  const x0 = x + bw / 2 - side / 2;
  const y0 = y + bh / 2 - side / 2;
  const sx0 = Math.max(0, x0);
  const sy0 = Math.max(0, y0);
  const sx1 = Math.min(full.width, x0 + side);
  const sy1 = Math.min(full.height, y0 + side);
  if (sx1 <= sx0 || sy1 <= sy0) return null;
  const crop = new OffscreenCanvas(LM_SIZE, LM_SIZE);
  const g = crop.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000"; // the part of the crop outside the frame stays black
  g.fillRect(0, 0, LM_SIZE, LM_SIZE);
  g.imageSmoothingQuality = "high";
  const k = LM_SIZE / side;
  g.drawImage(full, sx0, sy0, sx1 - sx0, sy1 - sy0, (sx0 - x0) * k, (sy0 - y0) * k, (sx1 - sx0) * k, (sy1 - sy0) * k);
  const px = g.getImageData(0, 0, LM_SIZE, LM_SIZE).data;
  const input = new Float32Array(LM_SIZE * LM_SIZE * 3); // height, width, RGB in 0..1
  for (let i = 0, j = 0; i < px.length; i += 4, j += 3) {
    input[j] = px[i] / 255;
    input[j + 1] = px[i + 1] / 255;
    input[j + 2] = px[i + 2] / 255;
  }
  const out = await lipNet.run({ input_12: new ort.Tensor("float32", input, [1, LM_SIZE, LM_SIZE, 3]) });
  if (out.Identity_1.data[0] < MIN_PRESENCE) return null;
  const p = out.Identity.data; // 478 landmarks as x, y, z
  const d = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1]);
  const width = d(78, 308);
  return width < 1e-3 ? null : d(13, 14) / width;
}

async function detect(id, rgba, w, h) {
  const { full, small, dw, dh } = prepare(rgba, w, h);
  const boxes = await findFaces(small, dw, dh);
  const kx = w / dw;
  const ky = h / dh;
  const faces = [];
  for (const [x, y, bw, bh] of boxes) {
    const mar = bh / dh >= MIN_FACE_H ? await mouthOpening(full, [x * kx, y * ky, bw * kx, bh * ky]) : null;
    faces.push([(x + bw / 2) / dw, (y + bh / 2) / dh, bh / dh, mar]);
  }
  self.postMessage({ type: "faces", id, faces });
}

self.onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === "load") await load();
    else if (msg.type === "detect") await detect(msg.id, msg.rgba, msg.w, msg.h);
  } catch (err) {
    self.postMessage({ type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
