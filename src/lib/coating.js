// Coating batches: conversion between the stored flat `lines` and the batch form, the automatic total, and the checks.
// (pure functions - no React, no database)
import { COAT_BATCH_KEYS, coatBatches, coatLen, hasVal, num, uid, SPEC_RE } from "./production";

const r4 = (n) => +Number(n).toFixed(4);
const str = (v) => (hasVal(v) ? String(v).trim() : "");

// sum of the lengths of the specs  (specs = strings or { spec })
export const specsSum = (specs) => r4((specs || []).reduce((s, x) => s + coatLen(typeof x === "string" ? x : x?.spec), 0));

// glue / cross-linker / mesh are typed ON THE ROW (spec row) they belong to - exactly like the paper sheet; nothing is ever added together
export const MAT_KEYS = ["glue105", "glue108", "xlink", "mesh"];
export const hasMats = (m) => MAT_KEYS.some((k) => hasVal(m?.[k]));
const strMats = (m) => Object.fromEntries(MAT_KEYS.filter((k) => hasVal(m?.[k])).map((k) => [k, str(m[k])]));

export const emptyBatch = () => ({
  id: uid(), rawType: "", rawSpec: "", rawMeters: "", outType: "", tubes: "", customer: "", waste: "",
  total: "", totalManual: false, specs: [{ _id: uid(), spec: "", mats: {} }],
});

// the total shown / saved: the manual one, or the automatic sum of the specs
export const autoTotal = (b) => { const s = specsSum(b.specs); return s > 0 ? String(s) : ""; };
export const batchTotal = (b) => (b.totalManual ? b.total : autoTotal(b));

// total typed by the user: empty -> back to automatic ; equal to the sum -> automatic ; different -> manual override
export const withTotal = (b, v) => {
  if (!hasVal(v)) return { ...b, total: "", totalManual: false };
  return { ...b, total: v, totalManual: Math.abs(num(v) - specsSum(b.specs)) > 1e-9 };
};
export const differsBy = (b) => { if (!b.totalManual || !hasVal(b.total)) return 0; return r4(num(b.total) - specsSum(b.specs)); };

// stored lines -> batches for the form.  A stored total that differs from the sum of the specs is kept as a MANUAL total (never overwritten).
// matRows = e.mats._rows (glue / cross-linker / mesh of each ROW, `i` = line index).  Old days saved without row detail (dayMats only) show those values on the first row.
export function linesToBatches(lines, matRows = [], dayMats = {}) {
  const byRow = new Map((matRows || []).map(({ i, ...m }) => [i, m]));
  const legacy = !(matRows || []).length && hasMats(dayMats);
  const list = coatBatches(lines).map((b) => {
    const h = b.head;
    const specs = [];
    b.lines.forEach((l) => {
      const m = byRow.get((lines || []).indexOf(l)) || {};
      if (hasVal(l.outSpec) || hasMats(m)) specs.push({ _id: uid(), spec: str(l.outSpec), mats: strMats(m) });
    });
    const total = str(h.outMeters);
    const manual = hasVal(total) && Math.abs(num(total) - specsSum(specs)) > 1e-9;
    return {
      id: b.id, rawType: str(h.rawType), rawSpec: str(h.rawSpec), rawMeters: str(h.rawMeters), outType: str(h.outType),
      tubes: str(h.tubes), customer: str(h.customer), waste: str(h.waste),
      total: manual ? total : "", totalManual: manual, specs: specs.length ? specs : [{ _id: uid(), spec: "" }],
    };
  });
  const out = list.length ? list : [emptyBatch()];
  if (legacy) { const f = out[0].specs[0]; f.mats = strMats(dayMats); }
  return out;
}

// batches -> flat lines (same shape as the Excel sheet) + the glue / cross-linker / mesh of every row.
// Total only on the first line of the batch; every other line = one spec row.  matRows = [{ i: line index, glue105, glue108, xlink, mesh }]
export function batchesToRows(batches) {
  const lines = [], matRows = [];
  (batches || []).forEach((b) => {
    const rows = (b.specs || []).map((x) => ({ spec: str(x.spec), mats: strMats(x.mats) })).filter((x) => x.spec || hasMats(x.mats));
    const data = { rawType: b.rawType, rawSpec: b.rawSpec, rawMeters: b.rawMeters, outType: b.outType, outMeters: batchTotal(b), tubes: b.tubes, customer: b.customer, waste: b.waste };
    if (!COAT_BATCH_KEYS.some((k) => hasVal(data[k])) && !rows.length) return;
    rows.forEach((r, j) => {
      if (hasMats(r.mats)) matRows.push({ i: lines.length, ...r.mats });
      lines.push(j === 0 ? { batch: b.id, ...data, ...(r.spec ? { outSpec: r.spec } : {}) } : { batch: b.id, ...(r.spec ? { outSpec: r.spec } : {}) });
    });
    if (!rows.length) lines.push({ batch: b.id, ...data });
  });
  return { lines, matRows };
}
export const batchesToLines = (batches) => batchesToRows(batches).lines;

const isNumber = (v) => { const n = Number(String(v).replace(/,/g, "")); return Number.isFinite(n) && n >= 0; };

// blocking errors: [{ code, args:[batchNumber, value] }].  Values that were already stored before this edit are accepted as they are (old data is never blocked).
export function validateBatches(batches, original = []) {
  const stored = new Set();
  (original || []).forEach((l) => Object.values(l).forEach((v) => stored.add(String(v).trim())));
  const fresh = (v) => hasVal(v) && !stored.has(String(v).trim());
  const errs = [];
  (batches || []).forEach((b, i) => {
    const n = i + 1;
    (b.specs || []).forEach((x) => { if (fresh(x.spec) && !SPEC_RE.test(x.spec)) errs.push({ code: "badSpec", args: [n, str(x.spec)] }); });
    if (fresh(b.rawSpec) && !SPEC_RE.test(b.rawSpec)) errs.push({ code: "badSpec", args: [n, str(b.rawSpec)] });
    [b.rawMeters, b.tubes, b.totalManual ? b.total : "", ...(b.specs || []).flatMap((x) => ["glue105", "glue108", "xlink"].map((k) => x.mats?.[k]))].forEach((v) => { if (fresh(v) && !isNumber(v)) errs.push({ code: "badNum", args: [n, str(v)] }); });
  });
  return errs;
}
