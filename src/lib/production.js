// Production sheets (the three monthly sheets the head office sends):
//   blow  = 吹塑投产  (film blowing)      print = 印刷投产 (printing)      coat = 涂布投产 (coating)
// ONE definition per stage drives the entry form, the list, the Excel export (same layout as the paper sheet) and the Excel import.
//
// A record ("entry") = one stage + one day:  { id, stage, date: "YYYY-MM-DD", mats: {...materials of the day}, signer, notes, lines: [ {...one row of the sheet} ] }

const M = (k, en, zh, text = false) => ({ k, en, zh, text });
const F = (k, kind, en, zh) => ({ k, kind, en, zh });   // kind: text | cat (film type) | spec (W*T*L) | num | cust (customer)

// layout = the columns of the Excel sheet, left to right.  t: date | mat | signer | line | blank
const D = { t: "date", zh: "日期", en: "Date" };
const S = { t: "signer", zh: "领料人（签字）", en: "Issued by (signature)" };
const B = (zh, en) => ({ t: "blank", zh, en });
const m = (k, zh, en) => ({ t: "mat", k, zh, en });
const l = (k, zh, en) => ({ t: "line", k, zh, en });

export const STAGES = {
  blow: {
    key: "blow", sheet: "吹塑投产", en: "Film blowing", zh: "吹塑", tone: "sky",
    mats: [M("hdpe", "High-Pressure Resin (KG)", "高压料（KG）"), M("lldpe", "Linear Resin (KG)", "线性料（KG）"), M("blackMB", "Black Masterbatch (KG)", "黑色母（KG)"), M("whiteMB", "White Masterbatch (KG)", "白色母（KG)"), M("fillerMB", "Filler Masterbatch (KG)", "填充母料（KG）"), M("recycled", "Recycled Material (KG)", "回料（KG）")],
    lines: [F("plan", "text", "Production Plan No.", "计划单号"), F("type", "cat", "Raw Film Type", "原膜品类"), F("spec", "spec", "Raw Film Specifications", "原膜规格"), F("rolls", "num", "Number of Rolls", "卷数"), F("weight", "num", "Weight", "重量"), F("meters", "num", "Length (Meters)", "米长"), F("waste", "text", "Scrap Film (Length in Meters)", "废膜（米长）")],
    groups: [{ from: 2, to: 7, zh: "吹膜领料", en: "Blown Film Raw Material Issued" }, { from: 9, to: 14, zh: "原膜产出", en: "Raw Film Output" }],
    layout: [D, l("plan", "计划单号", "Plan No."), m("hdpe", "高压料（KG）", "HDPE (kg)"), m("lldpe", "线性料（KG）", "LLDPE (kg)"), m("blackMB", "黑色母（KG)", "Black masterbatch (kg)"), m("whiteMB", "白色母（KG)", "White masterbatch (kg)"), m("fillerMB", "填充母料（KG）", "Filler masterbatch (kg)"), m("recycled", "回料（KG）", "Recycled (kg)"),
      S, l("type", "原膜品类", "Film type"), l("spec", "原膜规格", "Spec (W*T*L)"), B("原膜品规", "Grade"), l("rolls", "卷数", "Rolls"), l("weight", "重量", "Weight (kg)"), l("meters", "米长", "Meters"), l("waste", "废膜（米长）", "Waste (m)")],
    // the 4 numbers shown on the page (first = days); get(summary)
    stats: [["p_days", (s) => s.days], ["p_rolls", (s) => s.nums.rolls || 0], ["p_outMeters", (s) => s.nums.meters || 0], ["p_matKg", (s) => s.matsKg]],
    sumCols: [["p_rolls", (s) => s.nums.rolls || 0], ["p_outMeters", (s) => s.nums.meters || 0], ["p_matKg", (s) => s.matsKg]],
  },
  print: {
    key: "print", sheet: "印刷投产", en: "Printing", zh: "印刷", tone: "amber",
    mats: [M("waterGlue", "Water-Based Adhesive (KG)", "水胶（KG）"), M("waterInk", "Water-Based Ink (KG)", "水墨（KG）"), M("oilInk", "Oil-Based Ink (KG)", "油墨（KG）"), M("thinner", "Thinner (KG)", "稀释剂（KG）"), M("methanol", "Methanol (KG)", "甲醇 (KG)")],
    lines: [F("rawType", "cat", "Raw Film Type", "原膜品类"), F("rawSpec", "spec", "Specifications (Width × Thickness × Roll Length)", "型号规格（宽*厚*卷长）"), F("rawMeters", "num", "Raw Material Used (Meters)", "原材料领用数量（米数）"), F("outType", "cat", "Output Product Type", "产出产品品类"), F("outSpec", "spec", "Output Product Specifications", "产出产品规格型号"), F("outMeters", "num", "Output Length (Meters)", "产出米数"), F("customer", "cust", "Customer", "客户"), F("waste", "text", "Scrap Film (Length in Meters / Reason)", "废膜（米长、原因）"), F("note", "text", "Remarks", "备注")],
    groups: [{ from: 1, to: 9, zh: "印刷领料", en: "Printing Raw Materials Issued" }, { from: 10, to: 15, zh: "印刷膜产出", en: "Printed Film Output" }],
    layout: [D, m("waterGlue", "水胶（KG）", "Water glue (kg)"), m("waterInk", "水墨（KG）", "Water ink (kg)"), m("oilInk", "油墨（KG）", "Oil ink (kg)"), m("thinner", "稀释剂（KG）", "Thinner (kg)"), m("methanol", "甲醇 (KG)", "Methanol (kg)"),
      l("rawType", "原膜品类", "Raw film"), l("rawSpec", "型号规格（宽*厚*卷长）", "Spec (W*T*roll length)"), l("rawMeters", "原材料领用数量（米数）", "Raw meters used"), S,
      l("outType", "产出产品品类", "Output product"), l("outSpec", "产出产品规格型号", "Output spec"), l("outMeters", "产出米数", "Output meters"), l("customer", "客户", "Customer"), l("waste", "废膜（米长、原因）", "Waste (m, reason)"), l("note", "备注", "Note")],
    stats: [["p_days", (s) => s.days], ["p_rawMeters", (s) => s.nums.rawMeters || 0], ["p_outMeters", (s) => s.nums.outMeters || 0], ["p_matKg", (s) => s.matsKg]],
    sumCols: [["p_rawMeters", (s) => s.nums.rawMeters || 0], ["p_outMeters", (s) => s.nums.outMeters || 0], ["p_matKg", (s) => s.matsKg]],
  },
  coat: {
    key: "coat", sheet: "涂布投产", en: "Coating", zh: "涂布", tone: "emerald",
    mats: [M("glue105", "105 Adhesive (KG)", "105胶（KG)"), M("glue108", "108 Adhesive (KG)", "108胶（KG)"), M("xlink", "Crosslinking Agent (KG)", "交联剂(KG)"), M("mesh", "Mesh Count", "网线", true)],
    lines: [F("rawType", "cat", "Raw Film Type", "原膜品类"), F("rawSpec", "spec", "Specifications", "型号规格"), F("rawMeters", "num", "Raw Material Used (Meters)", "原材料领用数量（米数）"), F("outType", "cat", "Output Product Type", "产出产品品类"), F("outSpec", "spec", "Output Product Specifications", "产出产品规格型号"), F("outMeters", "num", "Output Length (Meters)", "产出米数"), F("tubes", "num", "Core Tubes Used (Output Rolls)", "管子领用数量（产出卷数）"), F("customer", "cust", "Customer", "客户"), F("waste", "text", "Scrap Film (Length in Meters / Reason)", "废膜（米长、原因）")],
    groups: [{ from: 1, to: 9, zh: "涂布领料", en: "Coating Raw Materials Issued" }, { from: 10, to: 16, zh: "涂布产出", en: "Coated Film Output" }],
    // 17 columns A..Q exactly like the head-office coating sheet: H "原膜品类型号规格", J signer and M "成品膜" are in the sheet but HIDDEN there (the exporter hides them too)
    layout: [D, m("glue105", "105胶（KG)", "Glue 105 (kg)"), m("glue108", "108胶（KG)", "Glue 108 (kg)"), m("xlink", "交联剂(KG)", "Cross-linker (kg)"), m("mesh", "网线", "Mesh line"),
      l("rawType", "原膜品类", "Raw film"), l("rawSpec", "型号规格", "Spec"), B("原膜品类型号规格", "Raw film type & spec"), l("rawMeters", "原材料领用数量（米数）", "Raw meters used"), S,
      l("outType", "产出产品品类", "Output product"), l("outSpec", "产出产品规格型号", "Output spec"), B("成品膜", "Finished film"), l("outMeters", "产出米数", "Output meters"), l("tubes", "管子领用数量（产出卷数）", "Tubes used (rolls out)"), l("customer", "客户", "Customer"), l("waste", "废膜（米长、原因）", "Waste (m, reason)")],
    stats: [["p_days", (s) => s.days], ["p_rawMeters", (s) => s.nums.rawMeters || 0], ["p_outMeters", (s) => s.nums.outMeters || 0], ["p_tubes", (s) => s.nums.tubes || 0]],
    sumCols: [["p_rawMeters", (s) => s.nums.rawMeters || 0], ["p_outMeters", (s) => s.nums.outMeters || 0], ["p_tubes", (s) => s.nums.tubes || 0]],
  },
};
export const STAGE_KEYS = ["blow", "print", "coat"];

// ---------- small helpers ----------
export const hasVal = (v) => v !== null && v !== undefined && String(v).trim() !== "";
export const num = (v) => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
export const uid = () => crypto.randomUUID();
export const fmtN = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const SPEC_RE = /^\s*\d+(\.\d+)?(\s*[*xX×]\s*\d+(\.\d+)?){1,2}\s*$/;   // 1325*2*5000  or  1240*800
export const specLen = (s) => { const p = String(s || "").split(/\s*[*xX×]\s*/); const n = p.length >= 3 ? parseFloat(p[2]) : NaN; return Number.isFinite(n) ? n : 0; };

// ---------- Coating: batch  ->  specs ----------
// One coating BATCH (one production run) has ONE "Output Length (Meters)" = the sum of the lengths of its output specs, and many specs.
// Storage is unchanged (the flat `lines` list, same as the Excel sheet): the FIRST line of a batch holds the batch data (raw film, raw meters,
// output type, TOTAL output meters, tubes, customer, waste) + its first spec; every following line holds only one more spec (outSpec).
// New records also carry `batch` (an id) on every line so the link spec -> batch is explicit; old records are grouped by the rule above.
export const COAT_BATCH_KEYS = ["rawType", "rawSpec", "rawMeters", "outType", "outMeters", "tubes", "customer", "waste"];
// length of one roll spec = its LAST number:  1240*800 -> 800   1295*4.3*1000 -> 1000
export const coatLen = (s) => { const p = String(s || "").trim().split(/\s*[*xX×]\s*/); const n = p.length >= 2 ? parseFloat(p[p.length - 1]) : NaN; return Number.isFinite(n) && n > 0 ? n : 0; };

// lines -> [{ id, head, lines }]   (head = first line of the batch)
export function coatBatches(lines) {
  const out = [];
  let cur = null;
  (lines || []).forEach((ln) => {
    const own = hasVal(ln.batch) ? String(ln.batch) : "";
    const data = COAT_BATCH_KEYS.some((k) => hasVal(ln[k]));
    const startsNew = !cur || (own ? own !== cur.id : data);
    if (startsNew) { cur = { id: own || uid(), head: ln, lines: [ln] }; out.push(cur); }
    else cur.lines.push(ln);
  });
  return out;
}

// "300米沾边断膜" -> 300 m   "开机20KG" -> 20 kg
export function wasteOf(txt) {
  let mm = 0, kg = 0;
  if (/剩余/.test(String(txt || ""))) return { m: 0, kg: 0 };          // "剩余400米" = 400 m LEFT over, not waste
  for (const x of String(txt || "").matchAll(/(\d+(?:\.\d+)?)\s*(kg|公斤|千克|米|m)(?![a-z])/gi)) { if (/^(kg|公斤|千克)$/i.test(x[2])) kg += +x[1]; else mm += +x[1]; }
  return { m: mm, kg };
}

// value the form proposes when a number box is left empty (and the user can still overwrite it)
export function autoVal(stage, line, k) {
  if (stage === "blow" && k === "meters") { const v = num(line.rolls) * specLen(line.spec); return v > 0 ? v : ""; }
  if ((stage === "print" || stage === "coat") && k === "rawMeters") { const v = specLen(line.rawSpec); return v > 0 ? v : ""; }
  return "";
}

export const emptyLine = () => ({});
export const emptyEntry = (stage, date) => ({ id: uid(), stage, date, mats: {}, signer: "", notes: "", lines: [emptyLine()], updatedAt: null });

// the form keeps everything as text while typing; this turns it into clean stored data
export function cleanEntry(e) {
  const st = STAGES[e.stage];
  const mats = {};
  st.mats.forEach((mt) => { const v = e.mats?.[mt.k]; if (!hasVal(v)) return; if (mt.text) mats[mt.k] = String(v).trim(); else if (num(v)) mats[mt.k] = num(v); });
  // coating: glue / cross-linker / mesh belong to the ROW they were written on (e.mats._rows = [{ i: line index, glue105, glue108, xlink, mesh }]).  Those rows are kept as they are;
  // the day values (mats) are only the sums, used for the statistics - the sheet never shows them when the rows exist.
  const rowMats = e.stage === "coat" && Array.isArray(e.mats?._rows) ? e.mats._rows.filter((r) => st.mats.some((mt) => hasVal(r[mt.k]))) : [];
  const rowIdx = new Set(rowMats.map((r) => r.i));
  const newIdx = new Map();
  const lines = [];
  (e.lines || []).forEach((ln, idx) => {
    const o = {};
    st.lines.forEach((f) => {
      let v = ln[f.k];
      if (f.kind === "num") { if (!hasVal(v)) v = autoVal(e.stage, ln, f.k); if (hasVal(v)) o[f.k] = Number.isFinite(Number(String(v).replace(/,/g, ""))) ? num(v) : String(v).trim(); }
      else if (hasVal(v)) o[f.k] = String(v).trim();
    });
    if (!Object.keys(o).length && !rowIdx.has(idx)) return;   // an empty line is dropped - except a coating row that only holds glue / mesh
    if (e.stage === "coat" && hasVal(ln.batch)) o.batch = String(ln.batch);   // the link spec -> batch
    newIdx.set(idx, lines.length);
    lines.push(o);
  });
  let _rows = null;
  if (rowMats.length) {
    _rows = rowMats.map((r) => {
      const o = { i: newIdx.get(r.i) };
      st.mats.forEach((mt) => { const v = r[mt.k]; if (!hasVal(v)) return; if (mt.text) o[mt.k] = String(v).trim(); else if (Number.isFinite(Number(String(v).replace(/,/g, "")))) o[mt.k] = num(v); });
      return o;
    }).filter((r) => r.i != null && st.mats.some((mt) => hasVal(r[mt.k])));
    st.mats.forEach((mt) => delete mats[mt.k]);
    st.mats.forEach((mt) => {
      const vals = _rows.map((r) => r[mt.k]).filter(hasVal);
      if (!vals.length) return;
      if (mt.text) mats[mt.k] = vals.join(" / "); else { const t = +vals.reduce((a, v) => a + num(v), 0).toFixed(4); if (t) mats[mt.k] = t; }
    });
    if (_rows.length) mats._rows = _rows;
  }
  if (e.stage === "print" && e.mats?._sheet) mats._sheet = e.mats._sheet;
  return { ...e, mats, lines, signer: (e.signer || "").trim(), notes: (e.notes || "").trim() };
}

// ---------- totals ----------
export function summarize(stage, entries) {
  const st = STAGES[stage];
  const s = { days: new Set(), lines: 0, mats: {}, matsKg: 0, nums: {}, wasteM: 0, wasteKg: 0 };
  entries.forEach((e) => {
    s.days.add(e.date);
    st.mats.forEach((mt) => { if (!mt.text && num(e.mats?.[mt.k])) { s.mats[mt.k] = (s.mats[mt.k] || 0) + num(e.mats[mt.k]); s.matsKg += num(e.mats[mt.k]); } });
    const heads = stage === "coat" ? new Set(coatBatches(e.lines).map((b) => b.head)) : null;   // coating: batch numbers are counted once, on the first line of the batch
    (e.lines || []).forEach((ln) => {
      s.lines++;
      if (!heads || heads.has(ln)) st.lines.forEach((f) => { if (f.kind === "num") s.nums[f.k] = (s.nums[f.k] || 0) + num(ln[f.k]); });   // only what was really recorded
      const w = wasteOf(ln.waste); s.wasteM += w.m; s.wasteKg += w.kg;
    });
  });
  s.days = s.days.size;
  return s;
}

// ---------- dates ----------
export const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayIso = () => isoOf(new Date());
export function presetRange(p) {
  const n = new Date(), y = n.getFullYear(), mo = n.getMonth();
  if (p === "today") return { preset: p, from: isoOf(n), to: isoOf(n) };
  if (p === "month") return { preset: p, from: isoOf(new Date(y, mo, 1)), to: isoOf(new Date(y, mo + 1, 0)) };
  if (p === "lastMonth") return { preset: p, from: isoOf(new Date(y, mo - 1, 1)), to: isoOf(new Date(y, mo, 0)) };
  if (p === "year") return { preset: p, from: `${y}-01-01`, to: `${y}-12-31` };
  return { preset: "all", from: "", to: "" };
}
export const inRange = (date, r) => (!r.from || date >= r.from) && (!r.to || date <= r.to);

// ---------- database rows ----------
export const fromRow = (r) => ({ id: r.id, stage: r.stage, date: r.entry_date, mats: r.materials || {}, signer: r.signer || "", notes: r.notes || "", lines: r.lines || [], updatedAt: r.updated_at, createdAt: r.created_at });
export const toRow = (e) => ({ id: e.id, stage: e.stage, entry_date: e.date, materials: e.mats || {}, lines: e.lines || [], signer: e.signer || "", notes: e.notes || "" });

// "Delete the {0} record of {1}?"  ->  fill(text, "Printing", "2026-09-01")
export const fill = (s, ...a) => a.reduce((x, v, i) => x.split(`{${i}}`).join(v), s);
