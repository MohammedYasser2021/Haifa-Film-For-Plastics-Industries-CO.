// Reads the lines of one page. Runs in a worker so the screen does not freeze.
import * as ort from "onnxruntime-web/wasm";

ort.env.wasm.numThreads = 1;

let engine;
async function loadEngine(base) {
  if (!engine) {
    const get = async (name) => {
      const res = await fetch(`${base}${name}`);
      if (!res.ok || /text\/html/.test(res.headers.get("content-type") || "")) throw new Error(`OCR_FILE_MISSING ${name}`);
      return res;
    };
    engine = (async () => {
      const [det, rec, dict] = await Promise.all([get("det.onnx"), get("rec.onnx"), get("dict.txt")]);
      const make = async (r) => ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ["wasm"] });
      return { det: await make(det), rec: await make(rec), chars: ["", ...(await dict.text()).split("\n"), " "] };
    })();
    engine.catch(() => { engine = null; });
  }
  return engine;
}

const canvas = (w, h) => new OffscreenCanvas(w, h);
// part of a canvas, resized, as the model wants it: planar BGR in -1..1
function tensor(src, sx, sy, sw, sh, w, h) {
  const c = canvas(w, h), g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, data = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) data[k * w * h + i] = px[i * 4 + 2 - k] / 127.5 - 1;
  return new ort.Tensor("float32", data, [1, 3, h, w]);
}

// where the text lines are: connected areas of the detection map, grown a little
async function findLines(det, page) {
  const k = 0.9, W = Math.round((page.width * k) / 32) * 32, H = Math.round((page.height * k) / 32) * 32;
  const out = await det.run({ [det.inputNames[0]]: tensor(page, 0, 0, page.width, page.height, W, H) });
  const p = out[det.outputNames[0]].data, seen = new Uint8Array(W * H), boxes = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || p[s] < 0.3) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, sum = 0, n = 0;
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sum += p[i]; n++;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && p[j] >= 0.3) { seen[j] = 1; stack.push(j); }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w < 4 || h < 4 || sum / n < 0.5) continue;
    const d = (w * h * 1.6) / (2 * (w + h)), fx = page.width / W, fy = page.height / H;
    const left = Math.max(0, (x0 - d) * fx), top = Math.max(0, (y0 - d) * fy);
    boxes.push({ x: left, y: top, w: Math.min(page.width, (x1 + 1 + d) * fx) - left, h: Math.min(page.height, (y1 + 1 + d) * fy) - top });
  }
  return boxes.sort((a, b) => a.y - b.y || a.x - b.x);
}

async function readPage({ det, rec, chars }, page) {
  const lines = [];
  for (const b of await findLines(det, page)) {
    if (b.x > page.width * 0.62 || b.w < b.h * 0.55) continue;      // the number columns: nothing to translate there
    const w = Math.min(1600, Math.max(48, Math.round((48 * b.w) / b.h)));
    const out = await rec.run({ [rec.inputNames[0]]: tensor(page, b.x, b.y, b.w, b.h, w, 48) });
    const { data, dims } = out[rec.outputNames[0]];
    let text = "", last = 0;
    for (let t = 0; t < dims[1]; t++) {
      let best = 0;
      for (let c = 1; c < dims[2]; c++) if (data[t * dims[2] + c] > data[t * dims[2] + best]) best = c;
      if (best && best !== last) text += chars[best] || "";
      last = best;
    }
    lines.push({ text, y: b.y / page.height });
  }
  return lines;
}

self.onmessage = async ({ data: { base, image } }) => {
  try {
    ort.env.wasm.wasmPaths = base;
    const reader = await loadEngine(base);
    const page = canvas(image.width, image.height);
    page.getContext("2d").drawImage(image, 0, 0);
    image.close();
    self.postMessage({ lines: await readPage(reader, page) });
  } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
};
