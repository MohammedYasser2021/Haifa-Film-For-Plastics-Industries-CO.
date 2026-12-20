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
  ["date", "Delivery date as text YYYY-MM-DD (a real date; a wrong or far-away date is flagged)", 12],
  ["customer", "Buyer name (English or Chinese, as saved in Customers)", 22],
  ["order_no", "Order number, e.g. HF + customer code + date", 16],
  ["product", "Optional free text (empty for normal film)", 12],
  ["color", `One of: ${COLORS.join(" / ")}`, 13],
  ["logo", `REQUIRED. One of: ${LOGOS.join(" / ")}. Empty or anything else -> the row is refused until fixed. When a brand name is written next to the film, write Logo here and the name in logo_brand`, 10],
  ["logo_brand", "Optional. The brand / logo name written on the note, copied exactly as written (Cladding PRO, FIRST, Alpha Bond ...). Only for rows with Logo; leave EMPTY if the note writes no name (never guess). A name here with 'No Logo' in the logo column is refused", 18],
  ["viscosity", `One of: ${VISCOSITIES.join(" / ")} (empty if not written on the note)`, 11],
  ["thickness_mic", "REQUIRED. Thickness in microns, a plain number (50). Empty or text -> the row is refused until fixed", 14],
  ["width_m", "Width in METERS (1.24 or 0.07).  A value of 10 or more is read as MILLIMETERS (1240 -> 1.24, 70 -> 0.07)", 10],
  ["length_m", "Meters per roll (number)", 10],
  ["qty", "Number of rolls (number)", 8],
  ["sheet_rolls", "Optional: total rolls written on the paper (first row of the delivery)", 12],
  ["price", "Unit price per sqm (number, may be empty)", 9],
  ["currency", `One of: ${CURRENCIES.join(" / ")}`, 10],
  ["notes", "Optional note (first row of the delivery)", 20],
  ["sheet_total_sqm", "Optional: total SQM written on the paper (first row of the delivery)", 16],
];

// Rules for the AI that converts a photo / PDF of a delivery note into this file. They travel INSIDE the sample file (sheet "Claude Rules"),
// so the person only attaches the photo + this sample; the importer ignores every sheet except "Deliveries".
export const CLAUDE_RULES = [
  ["1. File format", "Copy this file. Keep the sheet names and the header row of 'Deliveries' EXACTLY. Delete the sample rows (the ones marked 'Sample - delete'). Leave 'Instructions' and this sheet as they are. One row = one item; rows of the same delivery note share the same ref (1, 2, 3 ...)."],
  ["2. Dimensions like 70x200", "The FIRST number is the WIDTH in MILLIMETERS, the SECOND is the roll LENGTH in METERS. NEVER read the width as centimeters. width_m = mm / 1000 (70 -> 0.07, 50 -> 0.05, 30 -> 0.03); length_m = 200. A width already written in meters (1.24) stays as it is. Always write width in METERS."],
  ["3. Check the math BEFORE building the file", "For every row: width_m x length_m x qty must equal the sqm written on the paper (example: 0.07 x 200 x 611 = 8554). The sum of rolls and the sum of sqm must equal the totals written on the paper. If something does not match, STOP and tell the user - do not change the numbers to make them match. Use the unit labels written on the first line of the paper (e.g. 'roll' / 'sqm') to know which column is rolls and which is sqm."],
  ["4. Paper totals", "sheet_rolls and sheet_total_sqm go ONLY in the first row of each delivery, with the totals exactly as written on the paper."],
  ["5. Header data", "order_no exactly as written (HF + customer code + date YYYYMMDD, upper case). date as YYYY-MM-DD. customer as written. Put the invoice / note number in notes (e.g. 'Invoice 0054')."],
  ["6. Color", "From the written name, including Chinese: 乳白 = Milky White, 透明 = Clear, 黑白 = B & W, 蓝 = Blue. Allowed values: Clear / Milky White / B & W / Blue."],
  ["7. Logo and brand name", "logo = 'Logo' or 'No Logo'. When a brand / logo NAME is written next to the film on the note (e.g. 'Cladding PRO 透明 5C', 'FIRST 透明 3.5C', 'Alpha Bond 透明 5C', 'ALCAMORE 透明 5C'), write logo = Logo and put the name in logo_brand EXACTLY as written (keep the spelling and capital letters; do not translate it; do not write the colour, 5C / 3.5C or the viscosity in it). The note may carry the name on only some of its lines: each line gets its own logo_brand. If a line has NO name, leave logo_brand empty and do not copy the name of another line. Codes like 3.5C / 5C / 7C are NOT a brand name. Never invent a brand."],
  ["8. Fields that are not on the paper", "thickness_mic, price, currency, logo, logo_brand, viscosity: write them ONLY if they are written on the paper or the user told you. Otherwise leave them EMPTY - never guess - and list them in your reply so the user can fill them (the system will mark those rows red and ask for them in Edit - it never saves a missing logo / thickness / date as a default). Do not invent a viscosity from codes like '5C' that you cannot read clearly."],
  ["9. Your reply", "Show a short table: each row (width m, length m, rolls, sqm, logo / brand), the totals, and the unit price total if a price exists. Say clearly what you assumed or could not read. Do not write long explanations."],
  ["10. If the delivery is already in the system", "Tell the user to use the 'Replace saved delivery' button on the import review screen (same order number + date), or delete the old one first. Otherwise the system marks the new file as a duplicate."],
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
  row({ ref: 1, date: d1, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d1.replace(/-/g, "")}`, color: COLORS[1], logo: "Logo", logo_brand: "Alpha Bond", viscosity: "H", thickness_mic: 50, width_m: 1.2, length_m: 3000, qty: 1, price: 0.42, currency: "EGP" });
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

  // third sheet: the rules for the AI (ignored by the importer)
  const cr = wb.addWorksheet("Claude Rules");
  cr.addRow(["INSTRUCTIONS FOR CLAUDE (تعليمات لـ Claude)"]);
  cr.addRow(["When this file is attached together with a photo of a delivery note, create a NEW import file from the photo, following every rule below. The user does not repeat these rules each time. / لما الملف ده يتبعت مع صورة تسليمة، اعمل ملف import جديد من الصورة بكل القواعد دي."]);
  CLAUDE_RULES.forEach(([k, v]) => cr.addRow([k, v]));
  cr.mergeCells("A1:B1"); cr.mergeCells("A2:B2");
  cr.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  cr.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
  cr.getRow(2).font = { italic: true }; cr.getRow(2).alignment = { wrapText: true, vertical: "top" }; cr.getRow(2).height = 36;
  cr.getColumn(1).width = 34; cr.getColumn(2).width = 120;
  cr.eachRow((r, n) => { if (n > 2) { r.getCell(1).font = { bold: true }; r.eachCell((c) => { c.alignment = { wrapText: true, vertical: "top" }; }); r.height = Math.max(30, 15 * Math.ceil(String(r.getCell(2).value).length / 115) + 6); } });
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
