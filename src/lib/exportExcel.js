import ExcelJS from "exceljs";
import { SUPPLIER, totals, itemSqm, itemTotal, num, colSpans, SPEC_COLS, specText, curText, isAdhesive } from "./utils";

const FONT = "微软雅黑";
const thin = { style: "thin" };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };

// lang: the values (colour, logo, viscosity, thickness unit, currency, date format, buyer) follow the language of the app
// writes one delivery note into ws starting after row "o"; returns its last row
export function writeDelivery(ws, d, { lang = "en", buyer } = {}, o = 0) {
  if (isAdhesive(d)) return writeAdhesiveDelivery(ws, d, { lang, buyer }, o);
  [11.9, 9.5, 9.5, 11.5, 12.54, 9.5, 11, 15, 15, 22].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const cur = curText(d.currency, lang);
  const money = `#,##0.00" ${cur}"`;   // currency on the RIGHT of the number
  const set = (addr, value, { size = 10, bold = false, color, fill, align = "center", wrap = false, fmt } = {}) => {
    const c = ws.getCell(addr);
    c.value = value;
    c.font = { name: FONT, size, bold, color: color ? { argb: color } : undefined };
    c.alignment = { horizontal: align, vertical: "middle", wrapText: wrap };
    if (fill) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    if (fmt) c.numFmt = fmt;
  };

  // rows 1-4
  [["Supplier (卖家)", SUPPLIER], ["Buyer (买家)", buyer || d.buyer], ["Order No. (订单号)", d.orderNo]].forEach(([l, v], i) => {
    const r = o + i + 1;
    ws.mergeCells(`A${r}:F${r}`); ws.mergeCells(`G${r}:J${r}`);
    set(`A${r}`, l, { size: 12, align: "right" }); set(`G${r}`, v, { size: 12 });
    ws.getRow(r).height = 25;
  });
  const [y, m, day] = d.date.split("-").map(Number);
  ws.mergeCells(`A${o + 4}:F${o + 4}`); ws.mergeCells(`G${o + 4}:J${o + 4}`);
  set(`A${o + 4}`, "Delivery Date（发货日期）", { size: 11, bold: true, fill: "FFFFFF00" });
  set(`G${o + 4}`, new Date(Date.UTC(y, m - 1, day)), { size: 11, bold: true, fill: "FFFFFF00", fmt: lang === "zh" ? 'm"月"d"日"' : 'd mmm yyyy' });
  ws.getRow(o + 4).height = 25;

  // header row 5
  ["Color\n(颜色)", "Logo\n(印刷)", "Viscosity\n(粘度)", "Thickness\n(厚度/MM)", "Width\n(宽度/M)", "M/Roll\n(米数/M)", "Quantity\n(数量/Roll)", "Total SQM\n(总平方数/M2)", "Unit Price\n/sqm\n(单价)", "Total\n(总价)"]
    .forEach((h, i) => set(ws.getRow(o + 5).getCell(i + 1).address, h, { bold: true, wrap: true }));
  ws.getRow(o + 5).height = 49.5;

  // data rows
  const first = o + 6;
  const spans = Object.fromEntries(SPEC_COLS.map((k) => [k, colSpans(d.items, k)]));
  d.items.forEach((it, idx) => {
    const r = first + idx;
    ws.getRow(r).height = 23;
    SPEC_COLS.forEach((k, ci) => {            // each column merges on its own
      const n = spans[k][idx];
      if (n > 0) {
        const col = String.fromCharCode(65 + ci);
        set(`${col}${r}`, specText(it, k, lang), { wrap: true });
        if (n > 1) ws.mergeCells(`${col}${r}:${col}${r + n - 1}`);
      }
    });
    set(`E${r}`, num(it.width)); set(`F${r}`, num(it.length)); set(`G${r}`, num(it.qty));
    set(`H${r}`, { formula: `E${r}*F${r}*G${r}`, result: itemSqm(it) });
    set(`I${r}`, num(it.price), { fmt: money });
    set(`J${r}`, { formula: `H${r}*I${r}`, result: itemTotal(it) }, { fmt: money });
  });

  // total row
  const last = first + d.items.length - 1, tr = last + 1, T = totals(d);
  const red = { bold: true, color: "FFC00000", fill: "FFBFBFBF" };
  ws.mergeCells(`C${tr}:F${tr}`);
  ["A", "B", "C", "I"].forEach((c) => set(`${c}${tr}`, c === "A" ? "Total" : null, red));
  set(`G${tr}`, { formula: `SUM(G${first}:G${last})`, result: T.qty }, red);
  set(`H${tr}`, { formula: `SUM(H${first}:H${last})`, result: T.sqm }, { ...red, fmt: "0.0_ " });
  set(`J${tr}`, { formula: `SUM(J${first}:J${last})`, result: T.total }, { ...red, fmt: `#,##0.000" ${cur}"` });
  ws.getRow(tr).height = 23;

  // notes (left EMPTY in the customer's file) + receiver
  const nr = tr + 1;
  ws.mergeCells(`B${nr}:J${nr}`); ws.mergeCells(`A${nr + 1}:J${nr + 1}`);
  set(`A${nr}`, "Notes\n备注", { size: 11, wrap: true });
  set(`A${nr + 1}`, `收货人签字\nReceiver sign:${d.receiver ? "  " + d.receiver : ""}`, { size: 11, wrap: true });
  ws.getRow(nr).height = 33; ws.getRow(nr + 1).height = 42;

  for (let r = o + 1; r <= nr + 1; r++) for (let c = 1; c <= 10; c++) ws.getRow(r).getCell(c).border = BORDER;

  return nr + 1;
}

// ADHESIVE FILM delivery note: 11 columns (Gross Weight + Net Weight instead of Total SQM); the total = Net Weight x unit price per kg
function writeAdhesiveDelivery(ws, d, { lang = "en", buyer } = {}, o = 0) {
  [11.9, 9.5, 9.5, 11.5, 12.54, 9.5, 11, 12, 12, 13.5, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const cur = curText(d.currency, lang);
  const money = `#,##0.00" ${cur}"`;
  const set = (addr, value, { size = 10, bold = false, color, fill, align = "center", wrap = false, fmt } = {}) => {
    const c = ws.getCell(addr);
    c.value = value;
    c.font = { name: FONT, size, bold, color: color ? { argb: color } : undefined };
    c.alignment = { horizontal: align, vertical: "middle", wrapText: wrap };
    if (fill) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    if (fmt) c.numFmt = fmt;
  };
  [["Supplier (卖家)", SUPPLIER], ["Buyer (买家)", buyer || d.buyer], ["Order No. (订单号)", d.orderNo]].forEach(([l, v], i) => {
    const r = o + i + 1;
    ws.mergeCells(`A${r}:G${r}`); ws.mergeCells(`H${r}:K${r}`);
    set(`A${r}`, l, { size: 12, align: "right" }); set(`H${r}`, v, { size: 12 });
    ws.getRow(r).height = 25;
  });
  const [y, m, day] = d.date.split("-").map(Number);
  ws.mergeCells(`A${o + 4}:G${o + 4}`); ws.mergeCells(`H${o + 4}:K${o + 4}`);
  set(`A${o + 4}`, "Delivery Date（发货日期）", { size: 11, bold: true, fill: "FFFFFF00" });
  set(`H${o + 4}`, new Date(Date.UTC(y, m - 1, day)), { size: 11, bold: true, fill: "FFFFFF00", fmt: lang === "zh" ? 'm"月"d"日"' : 'd mmm yyyy' });
  ws.getRow(o + 4).height = 25;

  ["Color\n(颜色)", "Logo\n(印刷)", "Viscosity\n(粘度)", "Thickness\n(厚度/MM)", "Width\n(宽度/M)", "M/Roll\n(米数/M)", "Quantity\n(数量/Roll)", "Gross Weight\n(毛重/KG)", "Net Weight\n(净重/KG)", "Unit Price\n/kg\n(单价)", "Total\n(总价)"]
    .forEach((h, i) => set(ws.getRow(o + 5).getCell(i + 1).address, h, { bold: true, wrap: true }));
  ws.getRow(o + 5).height = 49.5;

  const first = o + 6;
  const spans = Object.fromEntries(SPEC_COLS.map((k) => [k, colSpans(d.items, k)]));
  d.items.forEach((it, idx) => {
    const r = first + idx;
    ws.getRow(r).height = 23;
    SPEC_COLS.forEach((k, ci) => {
      const n = spans[k][idx];
      if (n > 0) {
        const col = String.fromCharCode(65 + ci);
        set(`${col}${r}`, specText(it, k, lang), { wrap: true });
        if (n > 1) ws.mergeCells(`${col}${r}:${col}${r + n - 1}`);
      }
    });
    set(`E${r}`, num(it.width)); set(`F${r}`, num(it.length)); set(`G${r}`, num(it.qty));
    set(`H${r}`, num(it.gw), { fmt: "0.0#" }); set(`I${r}`, num(it.nw), { fmt: "0.0#" });
    set(`J${r}`, num(it.price), { fmt: money });
    set(`K${r}`, { formula: `I${r}*J${r}`, result: itemTotal(it) }, { fmt: money });
  });

  const last = first + d.items.length - 1, tr = last + 1, T = totals(d);
  const red = { bold: true, color: "FFC00000", fill: "FFBFBFBF" };
  ws.mergeCells(`C${tr}:F${tr}`);
  ["A", "B", "C", "J"].forEach((c) => set(`${c}${tr}`, c === "A" ? "Total" : null, red));
  set(`G${tr}`, { formula: `SUM(G${first}:G${last})`, result: T.qty }, red);
  set(`H${tr}`, { formula: `SUM(H${first}:H${last})`, result: T.gw }, { ...red, fmt: "0.0_ " });
  set(`I${tr}`, { formula: `SUM(I${first}:I${last})`, result: T.nw }, { ...red, fmt: "0.0_ " });
  set(`K${tr}`, { formula: `SUM(K${first}:K${last})`, result: T.total }, { ...red, fmt: `#,##0.000" ${cur}"` });
  ws.getRow(tr).height = 23;

  const nr = tr + 1;
  ws.mergeCells(`B${nr}:K${nr}`); ws.mergeCells(`A${nr + 1}:K${nr + 1}`);
  set(`A${nr}`, "Notes\n备注", { size: 11, wrap: true });
  set(`A${nr + 1}`, `收货人签字\nReceiver sign:${d.receiver ? "  " + d.receiver : ""}`, { size: 11, wrap: true });
  ws.getRow(nr).height = 33; ws.getRow(nr + 1).height = 42;

  for (let r = o + 1; r <= nr + 1; r++) for (let c = 1; c <= 11; c++) ws.getRow(r).getCell(c).border = BORDER;
  return nr + 1;
}

export async function exportExcel(d, opts) {
  const wb = new ExcelJS.Workbook();
  writeDelivery(wb.addWorksheet("Sheet1"), d, opts);
  await downloadWorkbook(wb, `${d.orderNo || "delivery"}.xlsx`);
}

export async function downloadWorkbook(wb, name) {
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = name;
  a.click(); URL.revokeObjectURL(a.href);
}
