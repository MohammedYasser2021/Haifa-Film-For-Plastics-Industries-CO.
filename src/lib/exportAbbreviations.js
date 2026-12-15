// Print / PDF / Excel of the abbreviations - one section or all of them.
import ExcelJS from "exceljs";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { downloadWorkbook } from "./exportExcel";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT = '"Microsoft YaHei","微软雅黑","Noto Sans SC","Segoe UI",Arial,sans-serif';
const ROWS_PER_PAGE = 26;

// groups = [{ key, title, rows: [{zh, en, note}] }]
const css = `
  .ab{font-family:${FONT};color:#0f172a;background:#fff;width:714px;padding:0}
  .ab h1{font-size:20px;margin:0 0 2px}.ab .meta{font-size:11px;color:#64748b;margin:0 0 12px}
  .ab h2{font-size:15px;margin:0 0 8px;padding:6px 10px;background:#e0f2fe;border-left:4px solid #0284c7}
  .ab table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px}
  .ab th,.ab td{border:1px solid #94a3b8;padding:5px 7px;text-align:start;vertical-align:top;word-break:break-word}
  .ab th{background:#f1f5f9;font-weight:700}
  .ab td.zh{font-weight:600}.ab td.en{font-weight:700;color:#075985}
`;
const tableHtml = (rows, head) => `<table><colgroup><col style="width:30%"><col style="width:30%"><col style="width:40%"></colgroup><thead><tr><th>${esc(head.zh)}</th><th>${esc(head.en)}</th><th>${esc(head.note)}</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="zh">${esc(r.zh)}</td><td class="en">${esc(r.en)}</td><td>${esc(r.note)}</td></tr>`).join("")}</tbody></table>`;
const pagesOf = (groups, head, title, stamp) => groups.flatMap((g) => {
  const chunks = []; for (let i = 0; i < Math.max(g.rows.length, 1); i += ROWS_PER_PAGE) chunks.push(g.rows.slice(i, i + ROWS_PER_PAGE));
  return chunks.map((rows, i) => `<div class="ab"><h1>${esc(title)}</h1><p class="meta">${esc(stamp)}</p><h2>${esc(g.title)}${chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : ""}</h2>${tableHtml(rows, head)}</div>`);
});

// ---- print (hidden iframe, the browser's own print dialog) ----
export function printAbbreviations(groups, head, title, stamp) {
  const pages = pagesOf(groups, head, title, stamp).map((p) => `<section style="page-break-after:always">${p}</section>`).join("");
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  doc.open(); doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:14mm}body{margin:0}${css}.ab{width:auto}</style></head><body>${pages}</body></html>`); doc.close();
  const go = () => { iframe.contentWindow.focus(); iframe.contentWindow.print(); setTimeout(() => iframe.remove(), 1500); };
  setTimeout(go, 250);
}

// ---- PDF (same approach as the delivery PDF: the page is drawn by the browser, so any Chinese character works) ----
export async function pdfAbbreviations(groups, head, title, stamp, name) {
  const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
  const pages = pagesOf(groups, head, title, stamp);
  try {
    for (let i = 0; i < pages.length; i++) {
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;left:-10000px;top:0;background:#fff;padding:0";
      host.innerHTML = pages[i];
      document.body.appendChild(host);
      await document.fonts?.ready;
      const canvas = await html2canvas(host, { scale: 2, backgroundColor: "#fff" });
      host.remove();
      const w = 595.28 - 56, h = Math.min((canvas.height / canvas.width) * w, 841.89 - 56);
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 28, 28, w, h);
    }
  } finally { style.remove(); }
  pdf.save(name);
}

// ---- Excel (one sheet per section) ----
export async function excelAbbreviations(groups, head, name) {
  const wb = new ExcelJS.Workbook();
  groups.forEach((g) => {
    const ws = wb.addWorksheet(g.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || g.key);
    ws.columns = [{ width: 30 }, { width: 38 }, { width: 55 }];
    const h = ws.addRow([head.zh, head.en, head.note]);
    h.eachCell((c) => { c.font = { bold: true, name: "微软雅黑" }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0F2FE" } }; c.border = { bottom: { style: "thin" } }; });
    g.rows.forEach((r) => { const row = ws.addRow([r.zh, r.en, r.note]); row.eachCell((c) => { c.font = { name: "微软雅黑" }; c.alignment = { vertical: "top", wrapText: true }; }); });
    ws.views = [{ state: "frozen", ySplit: 1 }];
  });
  await downloadWorkbook(wb, name);
}
