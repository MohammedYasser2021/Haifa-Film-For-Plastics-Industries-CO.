import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import DeliverySheet from "../components/DeliverySheet";

// Same page width / table position & width as the original PDF (334.463 pt wide); the page is only as tall as the content
export async function exportPdf(d, opts) {
  await exportPdfMany([d], { ...opts, scale: 3 }, `${d.orderNo || "delivery"}.pdf`);
}

// one PDF, one page per delivery note
export async function exportPdfMany(list, { lang = "en", buyer, scale = 2, onStep } = {}, name) {
  let pdf;
  for (const d of list) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff";
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(React.createElement(DeliverySheet, { delivery: d, exporting: true, lang, buyer })));
  await document.fonts?.ready;
  const canvas = await html2canvas(host, { scale, backgroundColor: "#fff" });
  root.unmount(); host.remove();
  // page height follows the content: same width, same table position / width as before, equal margin above and below
  const w = 232, h = (canvas.height / canvas.width) * w, M = 54;
  const PW = 334.463, PH = Math.ceil(h + M * 2);
  // jsPDF swaps width and height when "portrait" is asked for a page that is wider than tall (a short delivery) and the table was cut off,
  // so the orientation follows the shape and the width always stays PW
  const orientation = PH > PW ? "portrait" : "landscape";
  if (!pdf) pdf = new jsPDF({ unit: "pt", format: [PW, PH], orientation, compress: true });
  else pdf.addPage([PW, PH], orientation);
  pdf.addImage(canvas.toDataURL("image/png"), "PNG", 51, M, w, h);
  onStep?.();
  }
  pdf.save(name);
}
