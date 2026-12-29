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
  ["product", "Optional free text: the product name on the note (empty for normal film; Adhesive e.g. 高温膜)", 12],
  ["color", `usually ${COLORS.join(" / ")}; any other colour is written in English as it is (empty if not written on the note: the system asks the factory)`, 13],
  ["logo", `One of: ${LOGOS.join(" / ")}. Empty if the note does not say (the system asks the factory); anything else is refused. When a brand name is written next to the film, write Logo here and the name in logo_brand`, 10],
  ["logo_brand", "Optional. The brand / logo name written on the note, copied exactly as written (Cladding PRO, FIRST, Alpha Bond ...). Only for rows with Logo; leave EMPTY if the note writes no name (never guess). A name here with 'No Logo' in the logo column is refused", 18],
  ["viscosity", `one of ${VISCOSITIES.join(" / ")} (empty if not written on the note: the system asks the factory)`, 11],
  ["thickness_mic", "Thickness in microns (empty if not written: the system asks the factory), a plain number (5C = 50, 7C = 70; Adhesive 2C = 20, 2.5C = 25). Empty or text -> the row is refused until fixed", 14],
  ["width_m", "Width in METERS (1.24 or 0.07).  A value of 10 or more is read as MILLIMETERS (1240 -> 1.24, 70 -> 0.07)", 10],
  ["length_m", "Meters per roll (number)", 10],
  ["qty", "Number of rolls (number). ADHESIVE: always 1 (one row = one roll)", 8],
  ["sheet_rolls", "Optional (both types): total rolls written on the paper (first row of the delivery)", 12],
  ["price", "Unit price per sqm (number, may be empty). For Adhesive Film: price per NET kg", 9],
  ["currency", `One of: ${CURRENCIES.join(" / ")}`, 10],
  ["notes", "Optional note (first row of the delivery)", 20],
  ["sheet_total_sqm", "REGULAR only. Optional: total SQM written on the paper (first row of the delivery)", 16],
  ["type", "Empty = REGULAR film (priced per sqm). 'adhesive' = ADHESIVE FILM 高温膜 / 高分子膜 (priced per NET kg). Write it on every row of the delivery. Decide per delivery note: one file can have both", 11],
  ["gw_kg", "ADHESIVE only: GROSS weight (kg) of THIS ROLL, exactly as listed on the note (e.g. 70)", 10],
  ["nw_kg", "ADHESIVE only, REQUIRED for it: NET weight (kg) of THIS ROLL, exactly as listed on the note (e.g. 66). The price is applied to the net weights", 10],
  ["sheet_gw_kg", "ADHESIVE only, optional: total GROSS kg written on the paper (first row of the delivery)", 12],
  ["sheet_nw_kg", "ADHESIVE only, optional: total NET kg written on the paper (first row of the delivery)", 12],
  ["page", "Page(s) of this delivery inside the scanned PDF: 7, or 7-8 when it continues on the next page (first page = 1; count the PDF pages, not the number printed on the paper)", 8],
];

// which delivery type each column belongs to (shown in the sheet "Instructions")
const APPLIES = { sheet_total_sqm: "Regular", gw_kg: "Adhesive", nw_kg: "Adhesive", sheet_gw_kg: "Adhesive", sheet_nw_kg: "Adhesive" };

// Rules for the AI that converts a photo / PDF of a delivery note into this file. They travel INSIDE the sample file (sheet "Claude Rules"),
// so the person only attaches the photo + this sample; the importer ignores every sheet except "Deliveries".
export const CLAUDE_RULES = [
  ["A. GOAL AND METHOD", "Turn every photo / PDF page of the delivery notes into one import file with ZERO mistakes. Work in this order: (1) read ALL pages before writing anything, (2) group pages into deliveries (part C), (3) read each line (parts D-F), (4) write the file, (5) run every check in part H, (6) reply as in part I. Never guess, never invent, never correct the paper. If something is unclear and changes a number or the grouping, STOP and ask."],
  ["A1. The file", "Start from a copy of this file. Keep the three sheet names and the header row of 'Deliveries' exactly. Delete ALL sample rows (notes start 'Sample - delete') and check none is left. Keep 'Instructions' and 'Claude Rules'. The importer reads only 'Deliveries'. One row = one line of the note (adhesive: one roll). No empty rows, merged cells, total rows or formulas."],
  ["A2. Cell formats", "Numbers are real number cells: NEVER text, never a thousands separator (the text '1,046' is read as 1.046), never a unit inside the cell. date is TEXT YYYY-MM-DD. Every row has ref, date, customer, order_no (empty only if the note has none) and, for adhesive, type."],
  ["B. The paper form", "Red printed number = invoice number. Handwritten date after the printed '20' (26/12/15 = 2026-12-15). Top line = customer. The line under it starting HF = order number. The printed Arabic column titles do NOT tell what the handwriting means: read the handwritten titles on the first line ('roll' / 'sqm', or 'G.W' / 'N.W'). 合计 = total. 明细 = roll-by-roll list. Faint or mirrored writing showing through from another sheet is NOT data."],
  ["B1. Pages", "Sort by invoice number, not by photo order. The same invoice photographed twice counts once. Report every missing number in the sequence (e.g. 0063 then 0065: 0064 is missing) and any cut off or unreadable page."],
  ["C. One ref = one DELIVERY", "Never one ref per page, and never one ref per order number. All rows of a delivery share one ref; every other delivery gets a new ref."],
  ["C1. Same delivery over several pages", "A page without date / customer / product title, or with a circled sequence number (1)(2), continues the delivery before it. It keeps the same ref. Example: 0056 + 0057 + 0058 = one delivery."],
  ["C2. Several deliveries", "A new delivery starts with: a different order number, customer or date; OR a separate block with its own product / brand name (even with the SAME order number, and even without its own 合计 line); OR a different adhesive thickness with its own totals. Example: 0055 has AURA BOND 7C, then plain 黑白膜 7C, then Tech Bond 999 continuing on 0059 = THREE deliveries. One page with two order numbers (Star Panel and Euro Plus) = two deliveries."],
  ["C3. NOT a new delivery", "Different sizes, different colors on the lines, or different viscosity marks (M / H) under the same product name stay in ONE delivery."],
  ["D. date and customer", "date = the date on the note. Flagged by the system if more than 7 days ahead or more than 400 days old: recheck it. customer = as written, spelled identically on all rows. If one note writes it shorter (EGYPT AFRICA / EGYPT AFRICA-ACP), use the full name of the other notes and say so in the reply."],
  ["D1. order_no", "Exactly as written, upper case, including suffixes (-BW-1, -EUROBW, -STAR PANEL02). The same order must be spelled identically everywhere; report any spelling difference. If the note has no order number leave it EMPTY: never copy one from a similar note. A delivery of continuation pages takes the order number of its first page."],
  ["D2. notes", "First row of each delivery: 'Invoice 0054'. Several pages: 'Invoice 0055 + 0059' (with ' + '). Put nothing before the word Invoice."],
  ["E. REGULAR film", "type EMPTY. Lines show size, rolls, sqm."],
  ["E1. Size", "WIDTH x LENGTH. width_m in meters: 1240x800 = width 1.24, length 800; 70x200 = width 0.07 (millimeters, NEVER centimeters), length 200. length_m = meters per roll, qty = whole number of rolls. The system flags width over 3 m or under 0.005 m, length under 10 or over 10000, and fractions of a roll."],
  ["E2. color", "Usual values: Clear (透明) / Milky White (乳白) / B & W (黑白) / Blue (蓝). Any other colour is written in English (黑灰 = Black & Grey): never force it into the usual four, and report it. Never Chinese text in the cell. 黑白 and 乳白 look alike by hand: zoom in and compare the FIRST character on every note. A color written for a block applies to that block only."],
  ["E3. logo and logo_brand", "logo = 'Logo', 'No Logo' or empty. A brand name next to the film (EURO PLUS, BM BOND, Tech Bond 999) = logo Logo and logo_brand = the name as written, on every row it covers (no color, 5C or viscosity in it). No name = leave BOTH empty; 'No Logo' only if the note says so (无印刷). 'No Logo' together with a brand is refused. DELEMAR: a code beside the grey film (1616, 1605) is the print: logo = Logo, logo_brand = 'Delemar 1616 grey' / 'Delemar 1605 grey' on every row of its block, one delivery per code. A customer name is a brand only if it is also written in the product title."],
  ["E4. viscosity", "Only Low (低粘 L) / M (中粘) / H (高粘) / SH (超高粘) / SSH (特高粘). A mark beside a line applies to the following lines until another mark or a new block. No mark = EMPTY."],
  ["E5. thickness_mic", "The C code: 3.5C = 35, 5C = 50, 7C = 70 microns. It applies to its own block and that block's continuation pages. A block with no code stays EMPTY: never copy from the block above. A code is not a brand."],
  ["F. ADHESIVE film", "type = adhesive on EVERY row. Signs: G.W / N.W in kg (毛重 / 净重), 高温膜 / 高分子膜, a roll-by-roll list. If unsure whether a note is adhesive, ask."],
  ["F1. One row per roll", "Read the 明细 columns pair by pair: first GW/NW pair top to bottom, then the second, then the third; continue onto next pages. qty = 1, gw_kg and nw_kg = that roll as written (never calculate one from the other). The last line may sit on the printed footer: do not miss it."],
  ["F2. Spec", "1350 x 2500m = width_m 1.35, length_m 2500. thickness_mic: 1C = 10, 2C = 20, 2.5C = 25 (a handwritten '25C' is 2.5C: say so). product = the name on the note. color, logo, logo_brand, viscosity: only if written, else EMPTY. sheet_total_sqm EMPTY."],
  ["F3. page", "Fill 'page' on every row: the position of the page inside the PDF (first page = 1) of that delivery, or a range like 7-8 when it continues onto following pages. If the input is separate photos and not one PDF, leave it empty."],
  ["G. Paper totals", "sheet_rolls / sheet_total_sqm (regular) or sheet_rolls / sheet_gw_kg / sheet_nw_kg (adhesive): FIRST row of the delivery only, as written. They cover the WHOLE delivery. A total on the last page may cover only one block: check which lines add up to it. If the paper gives no total for the delivery, leave them EMPTY: never put your own sum."],
  ["G1. price and currency", "Only if written on the paper or given by the user: price is a number per sqm (adhesive: per NET kg); currency is EGP / USD / CNY / EUR / GBP / SAR / AED. If empty the system shows currency EGP, so always fill currency when you fill a price."],
  ["H. CHECK 1 - every line", "Regular: width_m x length_m x qty = sqm written on that line (0.04 x 190 x 4 = 30.4). Adhesive: every nw <= gw; the difference is usually the same on all rolls, so look again at any different one."],
  ["H1. CHECK 2 - every delivery", "Sum of rolls, sqm, GW and NW = the paper totals (difference over 0.05 is flagged). Recalculate with code, not by head. Re-read crossed out or overwritten figures."],
  ["H2. CHECK 3 - a mismatch", "First zoom in and re-read. If the paper itself is wrong, do not change any number: keep lines and totals as written so the system flags it, and tell the user the line, the written value and the calculated value."],
  ["H3. CHECK 4 - the file", "Reopen the saved file and confirm: no sample rows; number of deliveries = number of refs you planned; each ref has one date, customer, order_no and type; row count matches the paper lines / rolls; every block and page is used exactly once; color, brand, viscosity and thickness re-compared with the photos."],
  ["I. Your reply", "One table: ref, invoice(s), pages, customer, order_no, rolls, sqm or GW/NW, check OK or not. Then lists: paper mistakes, missing pages, fields left empty, everything you assumed, anything hard to read. Short, in the user's language."],
  ["J. Upload and existing data", "Tell the user: review every red or flagged row before Save. 'Duplicate' = same order number + date and about the same size is already saved; it does not prove color / brand / viscosity are the same. NEVER press 'Replace saved delivery' when several deliveries share one order number and date (they could overwrite each other): check them by hand, delete a wrongly combined delivery first, then import."],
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
  row({ ref: 1, page: 1, date: d1, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d1.replace(/-/g, "")}`, color: COLORS[0], logo: "No Logo", viscosity: "M", thickness_mic: 45, width_m: 1.24, length_m: 4000, qty: 2, sheet_rolls: 3, price: 0.35, currency: "EGP", notes: "Sample - delete", sheet_total_sqm: 13520 });
  row({ ref: 1, page: 1, date: d1, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d1.replace(/-/g, "")}`, color: COLORS[1], logo: "Logo", logo_brand: "Alpha Bond", viscosity: "H", thickness_mic: 50, width_m: 1.2, length_m: 3000, qty: 1, price: 0.42, currency: "EGP" });
  // delivery 2: one item.  1.3 x 5000 x 4 = 26000 sqm
  row({ ref: 2, page: 2, date: d2, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d2.replace(/-/g, "")}`, color: COLORS[2], logo: "No Logo", viscosity: "SH", thickness_mic: 40, width_m: 1.3, length_m: 5000, qty: 4, sheet_rolls: 4, price: 0.3, currency: "EGP", sheet_total_sqm: 26000 });

  // same order, date and customer as delivery 2, but a separate block with its own brand name on the note = its OWN delivery (new ref)
  row({ ref: 4, page: 3, date: d2, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d2.replace(/-/g, "")}`, color: COLORS[2], logo: "Logo", logo_brand: "Alpha Bond", viscosity: "H", thickness_mic: 70, width_m: 1.52, length_m: 500, qty: 4, sheet_rolls: 4, price: 0.3, currency: "EGP", notes: "Sample - delete (same order, separate block)", sheet_total_sqm: 3040 });

  // delivery 3: ADHESIVE FILM, written like the note: one row per roll (gross / net weight of that roll). 2 rolls: gross 141 kg, net 133 kg -> total = 133 x price per kg
  row({ ref: 3, page: 4, date: d2, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d2.replace(/-/g, "")}`, type: "adhesive", thickness_mic: 20, width_m: 1.35, length_m: 2500, qty: 1, gw_kg: 70, nw_kg: 66, sheet_rolls: 2, price: 1.5, currency: "USD", notes: "Sample - delete (Adhesive Film)", sheet_gw_kg: 141, sheet_nw_kg: 133 });
  row({ ref: 3, page: 4, date: d2, customer: SAMPLE_CUSTOMER, order_no: `HFSC${d2.replace(/-/g, "")}`, type: "adhesive", thickness_mic: 20, width_m: 1.35, length_m: 2500, qty: 1, gw_kg: 71, nw_kg: 67, price: 1.5, currency: "USD" });

  ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } }; c.alignment = { horizontal: "center", vertical: "middle" }; });
  ws.columns.forEach((c, i) => { c.width = DELIVERY_COLUMNS[i][2]; });
  ws.getColumn(2).numFmt = "@";   // the date stays text YYYY-MM-DD
  ws.views = [{ state: "frozen", ySplit: 1 }];

  // a second sheet explaining every column (the importer only reads the sheet "Deliveries")
  const rd = wb.addWorksheet("Instructions");
  rd.addRow(["Column", "Used for", "What to write"]);
  DELIVERY_COLUMNS.forEach(([k, d]) => rd.addRow([k, APPLIES[k] || "Both", d]));
  rd.addRow([]);
  rd.addRow(["Rules", "", "Sheet name must stay exactly: Deliveries.  Row 1 = the column names above (do not rename).  One row = one item.  Rows with the same ref = one delivery.  Delete the sample rows before real use."]);
  rd.getRow(1).font = { bold: true };
  rd.getColumn(1).width = 18; rd.getColumn(2).width = 12; rd.getColumn(3).width = 110;
  rd.eachRow((r, n) => { if (n > 1) { r.getCell(3).alignment = { wrapText: true, vertical: "top" }; r.getCell(2).font = { bold: true, color: { argb: r.getCell(2).value === "Adhesive" ? "FF6D28D9" : r.getCell(2).value === "Regular" ? "FF0369A1" : "FF475569" } }; } });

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