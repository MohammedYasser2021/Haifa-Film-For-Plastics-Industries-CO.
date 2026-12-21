import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import DeliverySheet from "../components/DeliverySheet";

export async function exportPdf(d, opts, name) {
  await exportPdfMany([d], { ...opts, scale: 3 }, name || `${d.orderNo || "delivery"}.pdf`);
}

// one PDF, one page per delivery note
export async function exportPdfMany(list, { lang = "en", buyer, scale = 2, onStep } = {}, name) {
  let pdf;
  for (const d of list) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff";
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(React.createElement(DeliverySheet, { delivery: d, exporting: true, lang, buyer: typeof buyer === "function" ? buyer(d) : buyer })));
  await document.fonts?.ready;
  const canvas = await html2canvas(host, { scale, backgroundColor: "#fff" });
  root.unmount(); host.remove();
  // a normal A4 page: the table takes the full width; a very long note is shrunk to fit on its page
  const PW = 595.28, PH = 841.89, M = 28;
  const k = Math.min((PW - M * 2) / canvas.width, (PH - M * 2) / canvas.height);
  const w = canvas.width * k, h = canvas.height * k;
  if (!pdf) pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  else pdf.addPage("a4", "portrait");
  pdf.addImage(canvas.toDataURL("image/png"), "PNG", (PW - w) / 2, M, w, h, undefined, "FAST");
  onStep?.();
  }
  pdf.save(name);
}
