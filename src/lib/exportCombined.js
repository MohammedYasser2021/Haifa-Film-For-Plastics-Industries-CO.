import { localISO, weekStartISO, logoBase } from "./utils";
import { writeDelivery } from "./exportExcel";

// All the chosen deliveries in ONE Excel sheet, one full delivery note under the other (each prints on its own page).
const safe = (s) => String(s).replace(/[\\/:*?"<>|]+/g, "-").trim();
// one delivery:  Customer_2026-12-19
export const deliveryName = (d, buyer) => safe([buyer || "No-customer", d.date].filter(Boolean).join("_"));
// several: customer (when they all share one) and the delivery date, or first_to_last
export function startName(list, label) {
  const names = [...new Set(list.map(label))];
  const dates = list.map((d) => d.date).filter(Boolean).sort();
  const span = !dates.length ? "" : dates[0] === dates[dates.length - 1] ? dates[0] : `${dates[0]}_to_${dates[dates.length - 1]}`;
  return [names.length === 1 ? safe(names[0] || "") : "", span].filter(Boolean).join("_");
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// the file name says what was filtered, e.g.  Missing-Siham_Jun-2026.xlsx
export function fileName(f, customers, { count, total, start = "" }) {
  const parts = [];
  if (f.miss) parts.push({ fu: "Missing-Fu", price: "Missing-Siham", any: "Missing" }[f.miss]);
  if (f.customer && !start) parts.push(f.customer.startsWith("b:") ? f.customer.slice(2) : customers.find((c) => c.id === f.customer)?.nameEn);
  if (f.month) parts.push(f.year ? `${MON[f.month - 1]}-${f.year}` : MON[f.month - 1]);
  else if (f.year) parts.push(f.year);
  if (f.from) parts.push(`from-${f.from}`);
  if (f.to) parts.push(`to-${f.to}`);
  if (f.added) {
    const day = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return localISO(x); };
    const a = f.added;
    parts.push(a.startsWith("m:") ? `Added-${MON[+a.slice(7) - 1]}-${a.slice(2, 6)}`
      : a === "today" ? `Added-${day(0)}` : a === "yesterday" ? `Added-${day(1)}`
      : `Added-from-${a === "week" ? weekStartISO() : day(Number(a) - 1)}`);
  }
  if (f.currency) parts.push(f.currency);
  if (f.color) parts.push(f.color);
  if (f.logo) parts.push(logoBase(f.logo) === "Logo" ? "Logo" : "No-Logo");
  if (f.thick) parts.push(`${f.thick}mic`);
  for (const [k, n] of [["qty", "qty"], ["sqm", "sqm"], ["total", "total"]]) if (f[`${k}Min`] || f[`${k}Max`]) parts.push(`${n}-${f[`${k}Min`] || ""}to${f[`${k}Max`] || ""}`);
  if (f.visc) parts.push(`viscosity-${f.visc}`);
  if (f.q.trim()) parts.push(`search-${f.q.trim()}`);
  if (!parts.length && !start) parts.push("All-deliveries", localISO());
  if (count < total) parts.push(`selected-${count}`);
  return `${[start, ...parts].filter(Boolean).join("_").replace(/[\\/:*?"<>|]+/g, "-").slice(0, 150)}.xlsx`;
}

export async function buildCombinedWorkbook(list, { lang, label }) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1", { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0, footer: 0 } } });
  let end = 0;
  list.forEach((d, i) => {
    end = writeDelivery(ws, d, { lang, buyer: label(d) }, i ? end + 2 : 0);
    if (i < list.length - 1) ws.getRow(end + 2).addPageBreak();
  });
  return wb;
}

export async function exportCombined(list, { lang, label, filename }) {
  const wb = await buildCombinedWorkbook(list, { lang, label });
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
