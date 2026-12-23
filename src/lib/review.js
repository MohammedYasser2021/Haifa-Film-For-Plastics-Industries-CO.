// "Review old": sorts every delivery of the files against the system into same / safe / diff / new.
import { compareItems } from "./compare";
import { startMerge, canTake, FIELDS } from "./merge";
import { isAdhesive, logoBase, logoBrand, logoFull, totals } from "./utils";

export function classify(file, saved, level) {
  const m = startMerge(saved, file), fields = FIELDS(isAdhesive(saved)), changed = new Set();
  let unpaired = m.lines.some((l) => !l.old || !l.file);
  for (const l of m.lines) for (const f of fields) {
    if (!canTake(file, l, f)) continue;
    // a bare "Logo" in the file says nothing against a brand that is already saved
    if (f === "logo" && logoFull(l.file.logo) === "Logo" && logoBrand(l.old.logo)) continue;
    const brandOnly = f === "logo" && logoBase(l.old.logo) === "Logo" && !logoBrand(l.old.logo) && !!logoBrand(l.file.logo);
    changed.add(brandOnly ? "brand" : f);
  }
  if (file.date !== saved.date) changed.add("date");
  if (file.orderNo && file.orderNo !== saved.orderNo) changed.add("orderNo");
  if (file.customerId && file.customerId !== saved.customerId) changed.add("buyer");
  const type = !unpaired && !changed.size ? "same" : !unpaired && level === 3 && changed.size === 1 && changed.has("brand") ? "safe" : "diff";
  return { type, changed: [...changed], unpaired };
}

const sig = (d) => `${totals(d).qty}-${Math.round(totals(d).sqm)}`;

export function buildReview(rows, list) {
  const units = [], claimed = new Set();
  for (const r of rows) {
    if (r.level >= 2) {
      (r.split || [r.delivery]).forEach((file, i) => {
        const saved = r.saved[i];
        claimed.add(saved.id);
        units.push({ key: `${saved.id}|${sig(file)}`, row: r, file, saved, ...classify(file, saved, r.level) });
      });
    } else units.push({ key: `new|${r.pages[0]}`, row: r, file: r.delivery, saved: r.saved?.[0] || null, type: "new", changed: [] });
  }
  const dates = rows.map((r) => r.date).filter(Boolean).sort();
  for (const s of list) if (!claimed.has(s.id) && s.date >= dates[0] && s.date <= dates[dates.length - 1]) units.push({ key: `only|${s.id}`, file: null, saved: s, type: "onlySystem", changed: [] });
  // totals of every month that the files cover: files against system
  const months = {};
  const add = (d, side) => { const k = d.date.slice(0, 7); const t = totals(d); months[k] ||= { file: [0, 0], system: [0, 0] }; months[k][side][0] += t.qty; months[k][side][1] += t.sqm; };
  rows.forEach((r) => add(r.delivery, "file"));
  list.forEach((s) => { if (months[s.date.slice(0, 7)]) add(s, "system"); });
  return { units, months: Object.entries(months).sort() };
}
