import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import StatementPage, { PAGE_W, PAGE_H, ROWS_FIRST, ROWS_NEXT } from "../components/StatementSheet";
import { buildStatement, todayIso } from "./receivables";
import { totals, plain, curText } from "./utils";

const METHOD = {
  ar: { cash: "نقدي", transfer: "تحويل بنكي", cheque: "شيك", other: "أخرى" }, en: { cash: "Cash", transfer: "Bank transfer", cheque: "Cheque", other: "Other" }, zh: { cash: "现金", transfer: "转账", cheque: "支票", other: "其他" } };

// one statement line -> printable row (document no., quantities / method + reference)
function toRow(l, lang) {
  if (l.kind === "delivery") {
    const T = totals(l.delivery);
    return { date: l.date, kind: "delivery", debit: l.debit, credit: 0, balance: l.balance, text: `${l.ref || "—"}  ·  ${plain(T.qty)} ${lang === "zh" ? "卷" : lang === "ar" ? "رول" : "rolls"}${T.sqm ? ` · ${plain(T.sqm)} m²` : ""}` };
  }
  const bits = [METHOD[lang]?.[l.method] || l.method, l.ref, l.notes].filter(Boolean);
  return { date: l.date, kind: "payment", debit: 0, credit: l.credit, balance: l.balance, text: bits.join("  ·  ") };
}

// account (from buildLedger) -> a PDF Blob of the customer statement, A4, several pages when needed
export async function statementPdf(account, { lang = "en", from = "", to = "", asOf = todayIso() } = {}) {
  const st = buildStatement(account, { from, to });
  const rows = st.lines.map((l) => toRow(l, lang));
  const showOpening = !!from && Math.abs(st.opening) > 0.004;
  // split into pages (the first page also carries the header, the last one the totals + aging)
  const pages = [];
  let i = 0;
  const first = ROWS_FIRST - (showOpening ? 1 : 0);
  pages.push(rows.slice(0, first)); i = first;
  while (i < rows.length) { pages.push(rows.slice(i, i + ROWS_NEXT)); i += ROWS_NEXT; }
  if (pages.length > 1 && pages.at(-1).length > ROWS_NEXT - 6) pages.push([]);   // keep room for totals + aging on the last page
  if (pages.length === 1 && rows.length > first - 5) pages.push([]);

  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_W}px;background:#fff`;
  document.body.appendChild(host);
  const root = createRoot(host);
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  try {
    for (let p = 0; p < pages.length; p++) {
      flushSync(() => root.render(React.createElement(StatementPage, {
        lang, party: account.name, currency: curText(account.currency, "en"), from, to, asOf, rows: pages[p], showOpening: p === 0 && showOpening, opening: st.opening,
        isFirst: p === 0, isLast: p === pages.length - 1, closing: st.closing, totalDebit: st.totalDebit, totalCredit: st.totalCredit, buckets: account.buckets, pageNo: p + 1, pageCount: pages.length,
      })));
      await document.fonts?.ready;
      const canvas = await html2canvas(host.firstChild, { scale: 2, backgroundColor: "#fff", width: PAGE_W, height: PAGE_H });
      if (p > 0) pdf.addPage("a4", "portrait");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 595.28, 841.89);
    }
  } finally { root.unmount(); host.remove(); }
  const safe = String(account.name).replace(/[\\/:*?"<>|]+/g, "-").trim() || "customer";
  return { blob: pdf.output("blob"), filename: `Statement-${safe}-${account.currency}-${asOf}.pdf` };
}

export function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// phones: opens the share sheet (WhatsApp, e-mail ...) with the PDF attached; elsewhere the file is simply downloaded.  -> "shared" | "downloaded"
export async function shareStatement(blob, filename, title) {
  const file = new File([blob], filename, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return "shared"; }
    catch (e) { if (e?.name === "AbortError") return "shared"; }
  }
  downloadBlob(blob, filename);
  return "downloaded";
}
