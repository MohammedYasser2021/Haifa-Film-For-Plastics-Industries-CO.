// Puts an English translation strip above every page of a scanned delivery PDF. Everything runs in the browser:
// no key, no paid service. The reading models (PaddleOCR PP-OCRv6 small, Apache-2.0) are in public/ocr.
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PDFDocument } from "pdf-lib";
import { pageInfo } from "./zhTerms";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MARK = "zh-en-fields";
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

async function readPage(worker, img) {
  const image = await createImageBitmap(img);
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.lines));
    worker.onerror = (e) => reject(new Error(e.message || "OCR_WORKER"));
    worker.postMessage({ base: new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href, image }, [image]);
  });
}

// the box above the page: a header with the customer, then a table with one row for every product
const COLS = [["#", "no", 0], ["LOGO BRAND", "brand", 0.07], ["COLOR", "color", 0.38], ["VISCOSITY", "viscosity", 0.57], ["THICKNESS", "thickness", 0.78]];
const INK = "#10303a", TEAL = "#0f5e66", MINT = "#e6f4f1", LINE = "#c5ded9";
function strip({ customer, rows, notes }, width) {
  const HEAD = 92, TH = 42, ROW = 54, count = Math.max(1, rows.length), inner = width - 32;
  const c = canvas(width, 16 + HEAD + TH + count * ROW + (notes.length ? 56 : 0) + 16), g = c.getContext("2d");
  const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const text = (value, x, y, size, color, max, weight = "bold") => {
    g.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`; g.fillStyle = color;
    g.fillText(value, x, y, max);
  };
  g.textBaseline = "middle";
  box(0, 0, c.width, c.height, "#ffffff");

  box(16, 16, inner, HEAD, TEAL);
  box(16, 16, 10, HEAD, "#f2b84b");
  text("CUSTOMER", 46, 42, 18, "#a9d8d2", inner / 2);
  text(customer || "Check paper", 46, 79, 36, "#ffffff", inner * 0.6);
  g.textAlign = "right";
  text("AUTO TRANSLATION", width - 40, 48, 20, "#ffffff", inner * 0.35);
  text("Please check against the paper", width - 40, 78, 18, "#a9d8d2", inner * 0.35, "normal");
  g.textAlign = "left";

  let y = 16 + HEAD;
  box(16, y, inner, TH, MINT);
  COLS.forEach(([label, , from]) => text(label, 30 + from * inner, y + TH / 2, 18, TEAL, inner * 0.18));
  y += TH;

  if (!rows.length) { text("No product written on this page", 30, y + ROW / 2, 26, INK, inner - 30); y += ROW; }
  rows.forEach((row, i) => {
    if (i % 2) box(16, y, inner, ROW, "#f6fbfa");
    COLS.forEach(([, key, from], k) => {
      const to = k + 1 < COLS.length ? COLS[k + 1][2] : 1, x = 30 + from * inner, max = (to - from) * inner - 24;
      const value = key === "no" ? String(i + 1) : row[key];
      if (value) return text(value, x, y + ROW / 2, 28, key === "no" ? TEAL : INK, max);
      box(x - 8, y + 10, Math.min(max, 170), ROW - 20, "#fff0d4");          // not read: stands out so it gets checked
      text("Check paper", x + 2, y + ROW / 2, 20, "#9a5b00", Math.min(max, 170) - 18);
    });
    y += ROW;
    box(16, y - 1, inner, 1, LINE);
  });

  if (notes.length) {
    box(16, y + 8, inner, 48, "#fff0d4");
    text(`NOTES:  ${notes.join("  ·  ")}`, 30, y + 32, 22, "#7a4800", inner - 30);
    y += 56;
  }
  box(16, y + 4, inner, 4, TEAL);
  return c;
}

// -> a new File with the strips (same number of pages, so page links stay right); an already translated file is returned as it is
export async function translatePdf(file, onProgress = () => {}, words = {}, customers = []) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = await PDFDocument.load(bytes);
  if (source.getKeywords()?.includes(MARK)) return file;
  const worker = new Worker(new URL("./ocr.worker.js", import.meta.url), { type: "module" });
  const shown = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const result = await PDFDocument.create();
  try {
    for (let n = 1; n <= shown.numPages; n++) {
      onProgress(n, shown.numPages);
      const pdfPage = await shown.getPage(n), view = pdfPage.getViewport({ scale: 2 });
      const img = canvas(Math.round(view.width), Math.round(view.height));
      await pdfPage.render({ canvasContext: img.getContext("2d"), viewport: view }).promise;
      const head = strip(pageInfo(await readPage(worker, img), words, customers), img.width);
      const headImage = await result.embedPng(head.toDataURL("image/png"));
      const width = view.width / 2, height = view.height / 2, extra = head.height / 2;
      const page = result.addPage([width, height + extra]);
      if (pdfPage.rotate) {                                             // turned pages are placed as pictures
        page.drawImage(await result.embedJpg(img.toDataURL("image/jpeg", 0.8)), { x: 0, y: 0, width, height });
      } else {                                                          // the original page itself: no quality loss
        const [x0, y0, x1, y1] = pdfPage.view;
        const original = await result.embedPage(source.getPage(n - 1), { left: x0, bottom: y0, right: x1, top: y1 });
        page.drawPage(original, { x: 0, y: 0, width, height });
      }
      page.drawImage(headImage, { x: 0, y: height, width, height: extra });
      pdfPage.cleanup();
    }
  } finally { worker.terminate(); await shown.destroy(); }
  result.setKeywords([MARK]);
  return new File([await result.save()], file.name, { type: "application/pdf" });
}
