// Coating batches: conversion between the stored flat `lines` and the batch form, the automatic total, and the checks.
// (pure functions - no React, no database)
import { COAT_BATCH_KEYS, coatBatches, coatLen, hasVal, num, uid, SPEC_RE } from "./production";

const r4 = (n) => +Number(n).toFixed(4);
const str = (v) => (hasVal(v) ? String(v).trim() : "");

// sum of the lengths of the specs  (specs = strings or { spec })
export const specsSum = (specs) => r4((specs || []).reduce((s, x) => s + coatLen(typeof x === "string" ? x : x?.spec), 0));

export const emptyBatch = () => ({
  id: uid(), rawType: "", rawSpec: "", rawMeters: "", outType: "", tubes: "", customer: "", waste: "",
  total: "", totalManual: false, specs: [{ _id: uid(), spec: "" }],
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
export function linesToBatches(lines) {
  const list = coatBatches(lines).map((b) => {
    const h = b.head;
    const specs = b.lines.map((l) => l.outSpec).filter(hasVal).map((x) => ({ _id: uid(), spec: str(x) }));
    const total = str(h.outMeters);
    const manual = hasVal(total) && Math.abs(num(total) - specsSum(specs)) > 1e-9;
    return {
      id: b.id, rawType: str(h.rawType), rawSpec: str(h.rawSpec), rawMeters: str(h.rawMeters), outType: str(h.outType),
      tubes: str(h.tubes), customer: str(h.customer), waste: str(h.waste),
      total: manual ? total : "", totalManual: manual, specs: specs.length ? specs : [{ _id: uid(), spec: "" }],
    };
  });
  return list.length ? list : [emptyBatch()];
}

// batches -> flat lines (same shape as the Excel sheet).  Total only on the first line of the batch; every other line = one spec.
export function batchesToLines(batches) {
  const lines = [];
  (batches || []).forEach((b) => {
    const specs = (b.specs || []).map((x) => str(x.spec)).filter(Boolean);
    const data = { rawType: b.rawType, rawSpec: b.rawSpec, rawMeters: b.rawMeters, outType: b.outType, outMeters: batchTotal(b), tubes: b.tubes, customer: b.customer, waste: b.waste };
    if (!COAT_BATCH_KEYS.some((k) => hasVal(data[k])) && !specs.length) return;
    lines.push({ batch: b.id, ...data, ...(specs[0] ? { outSpec: specs[0] } : {}) });
    specs.slice(1).forEach((sp) => lines.push({ batch: b.id, outSpec: sp }));
  });
  return lines;
}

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
    [b.rawMeters, b.tubes, b.totalManual ? b.total : ""].forEach((v) => { if (fresh(v) && !isNumber(v)) errs.push({ code: "badNum", args: [n, str(v)] }); });
  });
  return errs;
}
