// Decides which SAVED delivery is the same paper as a delivery read from a file.
// level 3 = sure, 2 = probably (the person checks), 1 = doubtful (only the header looks alike), 0 = not the same.
import { isAdhesive, logoBrand } from "./utils";
import { parseInvoice } from "./invoice";

const n = (v) => Math.round((parseFloat(v) || 0) * 10000) / 10000;
const txt = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
// the delivery note number(s) printed on the paper ("0055 + 0059" -> 55, 59)
const noteNos = (d) => String(d.invoice ?? parseInvoice(d.notes)).split("+").map((p) => p.trim().replace(/^0+(?=\d)/, "")).filter(Boolean);
// the print / logo names of a delivery, only when EVERY row has one
const brands = (d) => { const b = d.items.map((i) => txt(logoBrand(i.logo))); return b.length && b.every(Boolean) ? new Set(b) : null; };
const brandClash = (a, b) => { const x = brands(a), y = brands(b); return !!x && !!y && ![...x].some((v) => y.has(v)); };
const rowKey = (i, adh) => (adh ? `${n(i.nw)}|${n(i.gw)}` : `${n(i.width)}|${n(i.length)}|${n(i.qty)}`);
// share of identical rows (each saved row is used once), measured on the longer of the two
export const overlap = (a, b) => {
  const adh = isAdhesive(a), left = new Map();
  for (const i of b.items) { const k = rowKey(i, adh); left.set(k, (left.get(k) || 0) + 1); }
  let common = 0;
  for (const i of a.items) { const k = rowKey(i, adh); if (left.get(k) > 0) { common++; left.set(k, left.get(k) - 1); } }
  return common / Math.max(a.items.length, b.items.length, 1);
};

// the rows of `file` that belong to each saved part (null unless the parts together are EXACTLY the file's rows)
export function splitRows(file, parts) {
  const adh = isAdhesive(file);
  if (parts.reduce((t, p) => t + p.items.length, 0) !== file.items.length) return null;
  const options = [];
  parts.forEach((p, k) => p.items.forEach((s) => file.items.forEach((i) => {
    if (rowKey(i, adh) === rowKey(s, adh)) options.push({ k, s, i, score: ["viscosity", "color", "thickness", "logo"].filter((f) => String(i[f] || "") === String(s[f] || "")).length });
  })));
  const usedS = new Set(), owner = new Map();
  for (const o of options.sort((x, y) => y.score - x.score)) if (!usedS.has(o.s) && !owner.has(o.i)) { usedS.add(o.s); owner.set(o.i, o.k); }
  if (owner.size !== file.items.length) return null;
  return parts.map((_, k) => {
    const items = file.items.filter((i) => owner.get(i) === k), unk = {};
    for (const f of ["color", "logo"]) {   // "not written on the note" is kept by row position
      const u = file.unk?.[f];
      const rows = u ? items.map((i, x) => (u.rows.includes(file.items.indexOf(i) + 1) ? x + 1 : 0)).filter(Boolean) : [];
      if (rows.length) unk[f] = { rows, val: u.val };
    }
    return { ...file, items, unk: Object.keys(unk).length ? unk : null };
  });
}

function findSplit(file, existing, taken) {
  const order = txt(file.orderNo);
  const near = existing.filter((e) => !taken.has(e.id) && !!order && txt(e.orderNo) === order && e.date === file.date && isAdhesive(e) === isAdhesive(file)
    && ((!!file.customerId && file.customerId === e.customerId) || txt(file.buyer) === txt(e.buyer))).slice(0, 8);
  const found = [];
  for (let mask = 3; mask < 1 << near.length; mask++) {
    const parts = near.filter((_, k) => mask & (1 << k));
    const rows = parts.length > 1 && splitRows(file, parts);
    if (rows) found.push({ level: 3, saved: parts, split: rows });
  }
  return found.length === 1 ? found[0] : null;   // two possible groups = not sure
}

export function rate(file, saved) {
  if (isAdhesive(file) !== isAdhesive(saved)) return { level: 0, score: 0 };
  const rows = overlap(file, saved);
  const cust = (!!file.customerId && file.customerId === saved.customerId) || (!!txt(file.buyer) && txt(file.buyer) === txt(saved.buyer));
  const a = txt(file.orderNo), b = txt(saved.orderNo);
  const order = !!a && a === b, clash = !!a && !!b && a !== b;   // an empty order number never proves anything
  const days = Math.abs(Date.parse(file.date) - Date.parse(saved.date)) / 86400000;
  const date = days === 0;
  let level = 0;
  // One order number is delivered many times, so order + customer alone proves nothing: the ROWS must be alike.
  if (rows === 1 && cust && date && (order || (!a && !b))) level = 3;
  else if ((cust && rows >= 0.5 && date && !clash) || (cust && order && rows >= 0.8 && days <= 31) || (rows === 1 && order && date)) level = 2;
  else if ((date && rows > 0 && (cust || order)) || (cust && rows === 1 && (order || days <= 3))) level = 1;
  // Adhesive Film: another thickness usually means another note of the same order and day
  const th = (d) => n(d.items[0]?.thickness);
  if (isAdhesive(file) && th(file) && th(saved) && th(file) !== th(saved)) level = Math.min(level, 1);
  // the note number is the identity of the paper: two different numbers are two different deliveries
  const mine = noteNos(file), theirs = noteNos(saved);
  let number = false;
  if (mine.length && theirs.length) {
    number = mine.some((x) => theirs.includes(x));
    if (!number) level = rows === 1 && cust && date ? 2 : 0;   // everything else is equal: one of the two numbers may be misread
    else if (cust || date) level = rows === 1 && cust && date ? 3 : 2;
  }
  // another print name on every row = another product (e.g. "Delemar 1616 grey" / "Delemar 1605 grey"), even under one note number
  if (brandClash(file, saved)) level = rows === 1 && cust && date ? Math.min(level, 1) : 0;
  return { level, score: (number ? 10000 : 0) + level * 1000 + rows * 100 + (order ? 8 : 0) + (cust ? 4 : 0) + (date ? 2 : 0) };
}

// one saved delivery goes to ONE file delivery only, the best pairs first. Returns [{ level, saved: [...] }] in the order of `files`.
export function matchDeliveries(files, existing) {
  const pairs = [];
  files.forEach((f, i) => existing.forEach((e) => { const r = rate(f, e); if (r.level) pairs.push({ i, e, ...r }); }));
  pairs.sort((x, y) => y.score - x.score);
  const out = files.map(() => ({ level: 0, saved: [] })), taken = new Set();
  // whole matches first, then notes that were saved as several deliveries, then the less certain pairs
  files.forEach((file, i) => {
    if (pairs.some((p) => p.i === i && p.level === 3)) return;
    const exact = new Set(pairs.filter((p) => p.level === 3).map((p) => p.e.id));
    const s = findSplit(file, existing, new Set([...taken, ...exact]));
    if (s) { out[i] = s; s.saved.forEach((e) => taken.add(e.id)); }
  });
  for (const p of pairs) {
    if (out[p.i].level || taken.has(p.e.id)) continue;
    // an equally good second choice on either side = we can not be sure
    const tie = pairs.some((q) => q !== p && q.score === p.score && (q.i === p.i || q.e.id === p.e.id));
    out[p.i] = { level: tie ? Math.min(p.level, 2) : p.level, saved: [p.e] };
    taken.add(p.e.id);
  }
  // other possible ones that nobody claimed, so the person can switch to them in the comparison
  for (const p of pairs) if (out[p.i].level === 2 && !out[p.i].split && p.level === 2 && !taken.has(p.e.id)) out[p.i].saved.push(p.e);
  return out;
}
