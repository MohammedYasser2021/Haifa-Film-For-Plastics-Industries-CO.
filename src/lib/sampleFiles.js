// SAMPLE IMPORT FILES - downloaded from the import screens.
// Purpose: give the AI (or a person) the exact layout the system reads, e.g. "convert this scanned PDF into an Excel like this sample",
// so the converted file imports without any fixing.  Both files are built with the same code / column names the importers use,
// so they can never drift away from what the system accepts.
import ExcelJS from "exceljs";
import { COLORS, LOGOS, VISCOSITIES, CURRENCIES } from "./utils";
import { buildWorkbook } from "./productionExcel";
import { STAGE_KEYS } from "./production";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const download = (buf, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: XLSX_MIME }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const SAMPLE_CUSTOMER = "Sample Customer Co";

// ------------------------------------------------------------------  DELIVERIES  ------
// ONE row = ONE item of a delivery note.  Rows with the same `ref` = ONE delivery (the header values are read from its first row).
export const DELIVERY_COLUMNS = [
  ["ref", "Any text/number that is the same on every row of the SAME delivery note (e.g. 1, 2, 3 ...)", 8],
  ["date", "Delivery date as text YYYY-MM-DD", 12],
  ["customer", "Buyer name (English or Chinese, as saved in Customers)", 22],
  ["order_no", "Order number, e.g. HF + customer code + date", 16],
  ["product", "Optional free text (empty for normal film)", 12],
  ["color", `One of: ${COLORS.join(" / ")}`, 13],
  ["logo", `One of: ${LOGOS.join(" / ")}`, 10],
  ["viscosity", `One of: ${VISCOSITIES.join(" / ")} (empty if not written on the note)`, 11],
  ["thickness_mic", "Thickness in microns (number)", 14],
  ["width_m", "Width in METERS (1.24 or 0.07).  A value of 10 or more is read as MILLIMETERS (1240 -> 1.24, 70 -> 0.07)", 10],
  ["length_m", "Meters per roll (number)", 10],
  ["qty", "Number of rolls (number)", 8],
  ["sheet_rolls", "Optional: total rolls written on the paper (first row of the delivery)", 12],
  ["price", "Unit price per sqm (number, may be empty)", 9],
  ["currency", `One of: ${CURRENCIES.join(" / ")}`, 10],
  ["notes", "Optional note (first row of the delivery)", 20],
  ["sheet_total_sqm", "Optional: total SQM written on the paper (first row of the delivery)", 16],
];

export function buildDeliverySample(year = new Date().getFullYear()) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Delivery System";
  const ws = wb.addWorksheet("Deliveries");
  ws.addRow(DELIVERY_COLUMNS.map((c) => c[0]));
  // header ... then the sample deliveries  (keys in the same order as DELIVERY_COLUMNS)
  const row = (o) => ws.addRow(DELIVERY_COLUMNS.map(([k]) => o[k] ?? null));
  const d1 = iso(year, 1, 5), d2 = iso(year, 1, 12);
  // delivery 1: two items.  Paper total = 1.24 x 4000 x 2 + 1.2 x 3000 x 1 = 13520 sqm, 3 rolls
  row({ ref: 1, date: d1, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d1.replace(/-/g, "")}`, color: COLORS[0], logo: "No Logo", viscosity: "M", thickness_mic: 45, width_m: 1.24, length_m: 4000, qty: 2, sheet_rolls: 3, price: 0.35, currency: "EGP", notes: "Sample - delete", sheet_total_sqm: 13520 });
  row({ ref: 1, date: d1, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d1.replace(/-/g, "")}`, color: COLORS[1], logo: "Logo", viscosity: "H", thickness_mic: 50, width_m: 1.2, length_m: 3000, qty: 1, price: 0.42, currency: "EGP" });
  // delivery 2: one item.  1.3 x 5000 x 4 = 26000 sqm
  row({ ref: 2, date: d2, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d2.replace(/-/g, "")}`, color: COLORS[2], logo: "No Logo", viscosity: "SH", thickness_mic: 40, width_m: 1.3, length_m: 5000, qty: 4, sheet_rolls: 4, price: 0.3, currency: "EGP", sheet_total_sqm: 26000 });

  ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } }; c.alignment = { horizontal: "center", vertical: "middle" }; });
  ws.columns.forEach((c, i) => { c.width = DELIVERY_COLUMNS[i][2]; });
  ws.getColumn(2).numFmt = "@";   // the date stays text YYYY-MM-DD
  ws.views = [{ state: "frozen", ySplit: 1 }];

  // a second sheet explaining every column (the importer only reads the sheet "Deliveries")
  const rd = wb.addWorksheet("Instructions");
  rd.addRow(["Column", "What to write"]);
  DELIVERY_COLUMNS.forEach(([k, d]) => rd.addRow([k, d]));
  rd.addRow([]);
  rd.addRow(["Rules", "Sheet name must stay exactly: Deliveries.  Row 1 = the column names above (do not rename).  One row = one item.  Rows with the same ref = one delivery.  Delete the sample rows before real use."]);
  rd.getRow(1).font = { bold: true };
  rd.getColumn(1).width = 18; rd.getColumn(2).width = 110;
  return wb;
}
export async function downloadDeliverySample() {
  download(await buildDeliverySample().xlsx.writeBuffer(), "deliveries-import-sample.xlsx");
}

// ------------------------------------------------------------------  PRODUCTION  ------
// The production import reads the same sheets this system EXPORTS (吹塑投产 / 印刷投产 / 涂布投产), so the sample is a real export of
// example days: one workbook with the three stages (blowing, printing, coating).
export function sampleProductionEntries(year = new Date().getFullYear()) {
  const spec = "1240*45*3000";   // width * thickness * roll length
  const base = { signer: "Sample", notes: "", updatedAt: null };
  return [
    { ...base, id: "sample-blow", stage: "blow", date: iso(year, 1, 5), mats: { hdpe: 500, lldpe: 300, whiteMB: 20 },
      lines: [{ plan: "PL-001", type: COLORS[0], spec, rolls: 2, weight: 270, meters: 6000, waste: "" }, { plan: "PL-002", type: COLORS[1], spec, rolls: 3, weight: 400, meters: 9000, waste: "120 trial" }] },
    { ...base, id: "sample-print", stage: "print", date: iso(year, 1, 5), mats: { waterInk: 12, thinner: 4 },
      lines: [{ rawType: COLORS[0], rawSpec: spec, rawMeters: 6000, outType: `${COLORS[0]} Logo`, outSpec: spec, outMeters: 5800, customer: SAMPLE_CUSTOMER, waste: "200 start-up", note: "" }] },
    { ...base, id: "sample-coat", stage: "coat", date: iso(year, 1, 5), mats: { glue105: 60, glue108: 20, xlink: 3, mesh: "200" },
      lines: [{ rawType: COLORS[0], rawSpec: spec, rawMeters: 6000, outType: COLORS[0], outSpec: spec, outMeters: 5900, tubes: 2, customer: SAMPLE_CUSTOMER, waste: "100 trial" }] },
  ];
}
export function buildProductionSample(year = new Date().getFullYear()) {
  // summary:false = only the three data sheets, no totals row / summary sheet
  return buildWorkbook({ entries: sampleProductionEntries(year), stages: STAGE_KEYS, from: "", to: "", summary: false, headerLang: "zh" });
}
export async function downloadProductionSample() {
  download(await buildProductionSample().xlsx.writeBuffer(), "production-import-sample.xlsx");
}
