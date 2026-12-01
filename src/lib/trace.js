// Batch traceability - pure functions (no React, no database).
//
// A production BATCH ("lot") gets a short code from the day it was made:
//     BL-261101-2   = film blowing, 1 Nov 2026, 2nd row of that day
//     PR-261101-1   = printing      CT-261101-3 = coating, 3rd batch of that day
// The code is what the operator writes on the roll label and what the delivery is linked to.
// A delivery link also keeps a SNAPSHOT of the batch (stage, date, plan no., spec, customer, meters): if somebody later edits the
// production day so that the code now points at something different, the link is flagged instead of silently showing wrong data.
import { coatBatches, hasVal, num } from "./production";

export const STAGE_PREFIX = { blow: "BL", print: "PR", coat: "CT" };
const yymmdd = (iso) => String(iso || "").replace(/-/g, "").slice(2, 8);
export const lotCode = (stage, date, n) => `${STAGE_PREFIX[stage]}-${yymmdd(date)}-${n}`;
export const normLot = (s) => String(s || "").trim().toUpperCase().replace(/\s+/g, "");

const t = (v) => (hasVal(v) ? String(v).trim() : "");

// production entries -> [lot]   lot = { code, stage, date, entryId, plan, customer, type, specs[], meters }
export function lotsFromEntries(entries) {
  const lots = [];
  (entries || []).forEach((e) => {
    if (e.stage === "coat") {
      coatBatches(e.lines).forEach((b, i) => {
        const h = b.head;
        if (!Object.keys(h).some((k) => k !== "batch" && hasVal(h[k]))) return;
        const specs = b.lines.map((l) => t(l.outSpec)).filter(Boolean);
        lots.push({ code: lotCode("coat", e.date, i + 1), stage: "coat", date: e.date, entryId: e.id, plan: "", customer: t(h.customer), type: t(h.outType), specs, meters: num(h.outMeters), rawSpec: t(h.rawSpec) });
      });
      return;
    }
    let n = 0;
    (e.lines || []).forEach((l) => {
      if (!Object.keys(l).some((k) => hasVal(l[k]))) return;
      n++;
      if (e.stage === "blow") lots.push({ code: lotCode("blow", e.date, n), stage: "blow", date: e.date, entryId: e.id, plan: t(l.plan), customer: "", type: t(l.type), specs: [t(l.spec)].filter(Boolean), meters: num(l.meters), rawSpec: "" });
      else lots.push({ code: lotCode("print", e.date, n), stage: "print", date: e.date, entryId: e.id, plan: "", customer: t(l.customer), type: t(l.outType), specs: [t(l.outSpec)].filter(Boolean), meters: num(l.outMeters), rawSpec: t(l.rawSpec) });
    });
  });
  return lots.sort((a, b) => b.date.localeCompare(a.date) || a.code.localeCompare(b.code));
}

// what is stored with a link (small and stable)
export const snapshotOf = (lot) => ({ stage: lot.stage, date: lot.date, plan: lot.plan || "", customer: lot.customer || "", type: lot.type || "", specs: lot.specs || [], meters: lot.meters || 0 });
export const sigOf = (s) => [s?.stage, s?.date, s?.plan, (s?.specs || []).join("+"), Math.round(num(s?.meters))].map((x) => String(x ?? "")).join("|");

// a delivery link { lot, stage, snapshot, note, manual }
export const linkFromLot = (lot) => ({ lot: lot.code, stage: lot.stage, snapshot: snapshotOf(lot), note: "", manual: false });
export const manualLink = (code) => ({ lot: normLot(code), stage: "", snapshot: {}, note: "", manual: true });

// the current production lot a link points at (null for a typed code that matches nothing) + whether it changed since linking
export function resolveLink(link, lotMap) {
  const lot = lotMap.get(normLot(link.lot)) || null;
  const changed = !!(lot && link.snapshot && Object.keys(link.snapshot).length && sigOf(snapshotOf(lot)) !== sigOf(link.snapshot));
  return { lot, changed };
}

// lot code -> lot,  and  lot code -> [{ delivery, link }]
export function indexTrace(lots, deliveries) {
  const lotMap = new Map(lots.map((l) => [normLot(l.code), l]));
  const byLot = new Map();
  deliveries.forEach((d) => (d.links || []).forEach((lk) => {
    const k = normLot(lk.lot);
    if (!byLot.has(k)) byLot.set(k, []);
    byLot.get(k).push({ delivery: d, link: lk });
  }));
  return { lotMap, byLot };
}

// free-text match on a lot (code, plan, customer, film type, spec, date)
export function lotMatches(lot, q) {
  const s = String(q || "").trim().toLowerCase();
  if (!s) return true;
  const hay = [lot.code, lot.plan, lot.customer, lot.type, lot.rawSpec, lot.date, ...lot.specs].join(" ").toLowerCase();
  return s.split(/\s+/).every((w) => hay.includes(w));
}
