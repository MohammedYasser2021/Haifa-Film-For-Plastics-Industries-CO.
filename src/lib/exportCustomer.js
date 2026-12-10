import ExcelJS from "exceljs";
import { writeDelivery, downloadWorkbook } from "./exportExcel";
import { exportPdfMany } from "./exportPdf";

const safe = (s) => String(s).replace(/[\\/:*?"<>|[\]]/g, "-").trim();

// -> [{ name, ds }] : one group per customer, notes from oldest to newest
export function groupByCustomer(list, label) {
  const map = new Map();
  list.forEach((d) => {
    const name = label(d).trim(), k = name.toLowerCase();
    if (!map.has(k)) map.set(k, { name, ds: [] });
    map.get(k).ds.push(d);
  });
  const groups = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  groups.forEach((g) => g.ds.sort((a, b) => a.date.localeCompare(b.date) || a.orderNo.localeCompare(b.orderNo)));
  return groups;
}

const range = (ds) => (ds[0].date === ds.at(-1).date ? ds[0].date : `${ds[0].date}_to_${ds.at(-1).date}`);
const fileName = (g, ext) => `${safe(g.name)}_${range(g.ds)}.${ext}`;

// All the notes on ONE sheet, one under the other, each exactly like its single export and starting on its own printed page
export function customerWorkbook(g, lang) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1", { pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0, footer: 0 } } });
  let end = 0;
  g.ds.forEach((d, i) => {
    end = writeDelivery(ws, d, { lang, buyer: g.name }, i ? end + 2 : 0);
    if (i < g.ds.length - 1) ws.getRow(end + 2).addPageBreak();
  });
  return wb;
}

export async function exportCustomers(kind, groups, lang, onStep) {
  for (const g of groups) {
    if (kind === "pdf") await exportPdfMany(g.ds, { lang, buyer: g.name, onStep }, fileName(g, "pdf"));
    else { await downloadWorkbook(customerWorkbook(g, lang), fileName(g, "xlsx")); g.ds.forEach(() => onStep?.()); }
  }
}
