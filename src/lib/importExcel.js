import { itemSqm, num, COLORS, VISCOSITIES, CURRENCIES, normColor, isRealDate, today, isAdhesive, totals } from "./utils";
import { summarize } from "./missing";
import { matchDeliveries } from "./match";

// Reads the ORGANIZED sheet (sheet "Deliveries": one row = one item, rows with the same `ref` = one delivery) and builds the same
// row objects as the PDF reader, so the review table is shared.
const r1 = (x) => Math.round((x + 1e-9) * 10) / 10;
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
// numbers may come as text ("1,2") or the width in mm (1200 -> 1.2 m); the rest of the row is never changed
const toNum = (v) => { if (v == null || v === "") return v; const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : v; };
const toWidthM = (v) => { const n = toNum(v); return typeof n === "number" && n >= 10 ? +(n / 1000).toFixed(4) : n; };
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
// thickness: a number, optionally followed by a unit ("50", "50 mic", "٥٠", "50µm", "50 微米"). Anything else -> NaN (flagged, never saved as 0)
const toThickness = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v > 0 ? v : NaN;
  const m = String(v).replace(/[٠-٩]/g, (c) => AR_DIGITS.indexOf(c)).trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:mic(?:rons?)?|µm|μm|um|微米)?$/i);
  const n = m ? parseFloat(m[1].replace(",", ".")) : NaN;
  return n > 0 ? n : NaN;
};
// logo: only the clearly written values are accepted; empty or anything else is NOT turned into "No Logo" silently
const toLogo = (v) => {
  const s = String(v ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (/^(no logo|without logo|nologo|بدون لوجو|无印刷|无logo)$/.test(s)) return "No Logo";
  if (/^(logo|with logo|printed|لوجو|有印刷|有logo)$/.test(s)) return "Logo";
  const m = String(v ?? "").trim().match(/^(?:logo|لوجو|有印刷)\s*[:：-]\s*(.+)$/i);   // "Logo: Alpha" -> brand kept
  if (m) return `Logo:${m[1].trim()}`;
  return "";
};
// delivery type column: empty / "regular" = normal film (priced per m2);  "adhesive" (or the Chinese names 高温膜 / 高分子膜) = Adhesive Film (priced per NET kg)
const isAdhType = (v) => /^(adhesive|adh|高温膜|高分子膜)/i.test(String(v ?? "").trim());
// Excel date serial (e.g. 46373) -> YYYY-MM-DD
const serialToISO = (n) => new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
const cell = (v) => (v instanceof Date ? v : v && typeof v === "object" ? (v.result ?? v.text ?? (v.richText ? v.richText.map((x) => x.text).join("") : "")) : v);

const pageRange = (v) => {
  const m = String(v ?? "").trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
  const page = m ? +m[1] : "";
  return { page, pageEnd: m ? Math.max(page, +(m[2] || page)) : "" };
};

export async function readOrganizedFile(file) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.getWorksheet("Deliveries");
  if (!ws) throw new Error("NO_SHEET");
  const head = {};
  ws.getRow(1).eachCell((c, n) => { head[String(cell(c.value)).trim().toLowerCase()] = n; });
  for (const k of ["ref", "date", "customer", "order_no", "color", "width_m", "length_m", "qty"]) if (!head[k]) throw new Error(`NO_COLUMN ${k}`);
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const g = (k) => (head[k] ? cell(row.getCell(head[k]).value) : null);
    const brandCol = g("logo_brand") ?? g("brand") ?? g("logo_name");   // the brand written on the note (optional column; older files have none)
    let ref = g("ref");
    if (ref == null || ref === "") {
      if (!["width_m", "length_m", "qty"].some((k) => g(k) != null && g(k) !== "")) return;   // a truly empty row
      ref = `(no ref) row ${n}`;                                                                  // a row with data but no ref is shown as its own (incomplete) delivery, never dropped
    }
    rows.push({ line: n, ...pageRange(g("page")), ref: String(ref), date: g("date") instanceof Date ? g("date").toISOString().slice(0, 10) : (typeof g("date") === "number" && g("date") > 20000 && g("date") < 80000) ? serialToISO(g("date")) : String(g("date") ?? "").trim(),
      customer: String(g("customer") ?? "").trim(), order: String(g("order_no") ?? "").trim().toUpperCase(), color: String(g("color") ?? "").trim(),
      logo: String(g("logo") ?? "").trim(), logoBrand: String(brandCol ?? "").replace(/\s+/g, " ").trim(), viscosity: String(g("viscosity") ?? "").trim(), thickness: toThickness(g("thickness_mic")), width: toWidthM(g("width_m")), length: toNum(g("length_m")),
      type: String(g("type") ?? "").trim(), gw: toNum(g("gw_kg")), nw: toNum(g("nw_kg")), sheetGw: toNum(g("sheet_gw_kg")), sheetNw: toNum(g("sheet_nw_kg")),
      qty: toNum(g("qty")), product: String(g("product") ?? "").trim(), sheetRolls: toNum(g("sheet_rolls")), price: g("price"), currency: String(g("currency") ?? "").trim().toUpperCase(), notes: String(g("notes") ?? "").trim(), total: g("sheet_total_sqm") });
  });
  return rows;
}

// records -> rows for the review table
export function buildExcelRows(records, { customers, existing, source }) {
  const groups = new Map();
  records.forEach((r) => { if (!groups.has(r.ref)) groups.set(r.ref, []); groups.get(r.ref).push(r); });
  const taken = new Set();
  const rows = [...groups.entries()].map(([ref, recs]) => {
    const issues = [];
    const PER_ROW = ["noColor", "noLogo", "noThickness", "badThickness", "badViscosity", "oddWidth", "oddLength", "fracRolls", "adhGwLessNw"];
    // Adhesive Film has one row per roll (dozens of rows): the same per-row remark is shown once, not once per roll
    const add = (code, level = "warn", ...args) => { if (h_adhesive() && PER_ROW.includes(code) && issues.some((i) => i.code === code)) return; issues.push({ code, level, args }); };
    const h = recs[0];
    const adhesive = isAdhType(h.type);
    const h_adhesive = () => adhesive;   // Adhesive Film: the weights are read too; colour / logo / brand / viscosity / thickness that the note does not say are asked from the factory exactly like for regular film

    let cust = customers.find((c) => (c.aliases || []).some((a) => norm(a) === norm(h.customer))) || customers.find((c) => norm(c.nameEn) === norm(h.customer) || (c.nameZh && norm(c.nameZh) === norm(h.customer)));
    if (!cust && h.order.startsWith("HF")) cust = [...customers].filter((c) => c.code && h.order.startsWith(`HF${c.code}`)).sort((a, b) => b.code.length - a.code.length)[0];
    const buyer = cust ? cust.nameEn : h.customer;
    if (!buyer) add("noBuyer", "error"); else if (!cust) add("newCustomer");
    if (!h.order) add("noOrder");   // a note may really have no order number (the sheet then shows it empty): warn, but still allow saving
    if (!isRealDate(h.date)) add("badDate", "error", h.date);
    else { const days = (Date.parse(h.date) - Date.parse(today())) / 86400000; if (days > 7 || days < -400) add("oddDate", "warn", h.date); }   // a typo in the year/month is the usual mistake

    // rows of ONE delivery must agree on date / customer / order: the header is read from the first row only
    const diff = (k) => recs.some((r) => r[k] && r[k] !== h[k]);
    if (diff("date") || diff("customer") || diff("order") || recs.some((r) => r.type && isAdhType(r.type) !== adhesive)) add("mixedHeader", "error", ref);
    if (cust && h.customer && norm(cust.nameEn) !== norm(h.customer) && !(cust.nameZh && norm(cust.nameZh) === norm(h.customer))) add("customerGuessed", "warn", h.customer, cust.nameEn);

    let bareLogo = 0;   // rows with "Logo" but no brand name
    const flags = [];   // per row: what the note did not say (-> the "missing information" list / the message to the factory)
    const items = recs.map((r) => {
      const miss = new Set(); flags.push(miss);
      const color = normColor(r.color);   // any colour is accepted as written
      if (!color) { add("noColor", "warn", r.line); miss.add("color"); }
      else if (!COLORS.includes(color) && !issues.some((i) => i.code === "newColor" && i.args[1] === color)) add("newColor", "warn", r.line, color);   // shown once, so a typo is noticed before Save
      const visc = VISCOSITIES.find((v) => v.toLowerCase() === r.viscosity.toLowerCase()) || "";
      if (!visc) miss.add("viscosity");
      if (r.viscosity && !visc) add("badViscosity", "warn", r.line, r.viscosity);   // written but unknown: it used to vanish silently
      const w = typeof r.width === "number" ? r.width : NaN, L = typeof r.length === "number" ? r.length : NaN;
      if (w > 3 || (w > 0 && w < 0.005)) add("oddWidth", "warn", r.line, r.width);   // e.g. 7 (meaning 70 mm?) is read as 7 METERS
      if (L > 0 && (L < 10 || L > 10000)) add("oddLength", "warn", r.line, r.length);
      if (typeof r.qty === "number" && !Number.isInteger(r.qty)) add("fracRolls", "warn", r.line, r.qty);
      let logo = toLogo(r.logo);
      // brand column: a brand written on the note means the row HAS a logo. Logo / empty + brand -> "Logo:Brand".
      // "No Logo" + a brand is a contradiction: the row is refused until the person decides (the brand is kept in the form).
      if (r.logoBrand) {
        if (logo === "No Logo") add("logoConflict", "error", r.line, r.logoBrand);
        logo = `Logo:${r.logoBrand}`;
      }
      if (!logo) { add("noLogo", "warn", r.line); miss.add("logo"); }
      else if (logo === "Logo") { bareLogo++; miss.add("brand"); }
      if (r.thickness == null) add("noThickness", "warn", r.line); else if (Number.isNaN(r.thickness)) add("badThickness", "warn", r.line);
      if (!(r.thickness > 0)) miss.add("thickness");
      if (adhesive && typeof r.nw === "number" && typeof r.gw === "number" && r.gw < r.nw) add("adhGwLessNw", "warn", r.line);
      return { id: crypto.randomUUID(), color: color || COLORS[0], logo: logo || "No Logo", viscosity: visc,
        thickness: typeof r.thickness === "number" && r.thickness > 0 ? String(r.thickness) : "", width: String(r.width ?? ""), length: String(r.length ?? ""), qty: String(r.qty ?? ""),
        price: r.price != null && r.price !== "" ? String(r.price) : "",
        ...(adhesive && { adh: true, gw: r.gw != null && r.gw !== "" ? String(r.gw) : "", nw: r.nw != null && r.nw !== "" ? String(r.nw) : "" }) };   // Adhesive Film: gross / net weight of the roll
    });
    if (bareLogo) add("logoNoBrand", "warn", bareLogo);   // soft reminder only: some notes really do not write the brand
    if (adhesive && items.some((i) => !num(i.nw))) add("adhNoNet", "error", items.filter((i) => !num(i.nw)).length);   // the net weight is what is priced
    if (items.some((i) => !num(i.width) || !num(i.length) || !num(i.qty))) add("lineIncomplete", "error", items.filter((i) => !num(i.width) || !num(i.length) || !num(i.qty)).length);

    const sqm = items.reduce((s, i) => s + itemSqm(i), 0), rolls = items.reduce((s, i) => s + num(i.qty), 0);
    const gwSum = adhesive ? items.reduce((s, i) => s + num(i.gw), 0) : 0, nwSum = adhesive ? items.reduce((s, i) => s + num(i.nw), 0) : 0;
    const size = adhesive ? nwSum : sqm;
    const given = num(h.total);
    if (typeof h.sheetRolls === "number" && h.sheetRolls !== rolls) add("rollsMismatch", "warn", h.sheetRolls, rolls);
    const hasPrice = items.some((i) => num(i.price) > 0);
    if (!hasPrice) add("noPrice", "warn");
    else if (!h.currency) add("noCurrency", "warn");
    if (h.currency && !CURRENCIES.includes(h.currency)) add("badCurrency", "error", h.currency);
    if (adhesive) {   // the totals written on the paper are in kg: compare the net / gross weights
      if (typeof h.sheetNw === "number" && Math.abs(h.sheetNw - nwSum) > 0.05) add("adhNwMismatch", "warn", r1(h.sheetNw), r1(nwSum));
      if (typeof h.sheetGw === "number" && Math.abs(h.sheetGw - gwSum) > 0.05) add("adhGwMismatch", "warn", r1(h.sheetGw), r1(gwSum));
    } else if (h.total != null && h.total !== "" && Math.abs(given - sqm) > 0.05) add("totalMismatch", "warn", r1(given), r1(sqm));

    const key = `${h.order}|${h.date}|${adhesive ? "kg" : "m2"}${r1(size)}`;
    if (h.order && taken.has(key)) add("duplicate", "dup"); else if (h.order) taken.add(key);

    // the monthly sheet must show what is written on the paper (sheet_total_sqm / sheet_rolls) even when the rows add up to a slightly different number;
    // it is only used while the rows are unchanged (calcSqm / calcRolls are the row sums at import time)
    const paperRolls = typeof h.sheetRolls === "number" ? h.sheetRolls : null;
    const sheet = {};
    if (!adhesive && h.total != null && h.total !== "" && r1(given) !== r1(sqm)) sheet.sqm = r1(given);
    if (!adhesive && paperRolls != null && paperRolls !== rolls) sheet.rolls = paperRolls;
    if (Object.keys(sheet).length) { sheet.calcSqm = r1(sqm); sheet.calcRolls = rolls; }
    // colour / logo that the note did not say are saved with a placeholder (Clear / No Logo) and remembered here, so the delivery still shows as "missing" until it is answered
    const unk = {};
    for (const f of ["color", "logo"]) {
      const rowsF = flags.map((s, i) => (s.has(f) ? i + 1 : 0)).filter(Boolean);
      if (rowsF.length) unk[f] = { rows: rowsF, val: items[rowsF[0] - 1][f] };
    }
    const delivery = { kind: adhesive ? "adhesive" : "regular", id: crypto.randomUUID(), unk: Object.keys(unk).length ? unk : null, buyer, customerId: cust?.id || "", orderNo: h.order, date: h.date,
      currency: h.currency || "EGP", items, notes: h.notes || "", receiver: "", measure: adhesive ? "other" : "m", unitName: adhesive ? "kg" : "", measureTotal: "",
      product: h.product, sheet: Object.keys(sheet).length ? sheet : null };
    const status = issues.some((i) => i.level === "dup") ? "dup" : issues.some((i) => i.level === "error") ? "error" : issues.length ? "review" : "ok";
    return { saved: [], id: delivery.id, delivery, issues, status, rolls, sqm: adhesive ? 0 : r1(sqm), paperSqm: !adhesive && h.total != null && h.total !== "" ? r1(given) : null,
      kg: adhesive ? r1(nwSum) : null, paperKg: adhesive && typeof h.sheetNw === "number" ? r1(h.sheetNw) : null, pages: [ref], page: Math.min(...recs.filter((r) => r.page > 0).map((r) => r.page), Infinity) % Infinity || "", pageEnd: Math.max(...recs.map((r) => r.pageEnd || 0)) || "",
      paperRolls: typeof h.sheetRolls === "number" ? h.sheetRolls : null, date: h.date, replace: null, missing: summarize(!h.order, flags) };
  });
  // compare with the system only after ALL the files are read, so two of them can never claim the same saved delivery
  matchDeliveries(rows.map((r) => r.delivery), existing).forEach(({ level, saved, split }, k) => {
    if (!level) return;
    const row = rows[k], old = saved.length === 1 && level > 1 ? saved[0] : null;
    const priced = (d) => d.items.some((i) => num(i.price) > 0);
    Object.assign(row, { saved, level, split, hold: level < 3 });
    row.issues.push({ code: split ? "matchSplit" : ["matchUnsure", "matchLikely", "matchSure"][level - 1], level: level === 3 ? "dup" : "warn", args: [] });
    if (level === 3) row.status = "dup"; else if (row.status === "ok") row.status = "review";
    // "replace" takes every row from the file: never offered when that would erase saved prices
    if (old && !(priced(old) && !priced(row.delivery))) row.replace = { id: old.id, updatedAt: old.updatedAt, createdAt: old.createdAt, scanPath: old.scanPath, receiver: old.receiver, notes: old.notes };
  });
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.pages[0].localeCompare(b.pages[0]));
  return { rows, skipped: [], failed: [], weights: [] };
}
