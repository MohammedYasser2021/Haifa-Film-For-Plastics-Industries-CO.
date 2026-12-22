// "Edit the saved delivery": the saved delivery is edited next to the imported one, taking from the file only what the person chooses.
import { compareItems, value, FIELDS } from "./compare";
import { isAdhesive, logoFull, logoBrand, num, isRealDate } from "./utils";

// colour / logo that the note in the file did not say are placeholders (Clear / No Logo): never offered as a value to take
const placeholder = (file, item, f) => {
  const u = file.unk?.[f];
  return !!u && item[f] === u.val && u.rows.includes(file.items.indexOf(item) + 1);
};
export const fileValue = (file, item, f) => (!item || placeholder(file, item, f) ? "" : value(item, f));

// one line per pair; the saved rows keep their own order, the rows that are only in the file come last
export function startMerge(saved, file) {
  const at = (p) => (p.saved ? saved.items.indexOf(p.saved) : saved.items.length);
  const lines = compareItems(file.items, saved.items, isAdhesive(saved))
    .sort((a, b) => at(a) - at(b))
    .map((p, k) => ({ key: k, old: p.saved ? { ...p.saved } : null, file: p.file }));
  const { items, ...head } = saved;
  return { head, lines, touched: [] };   // touched = "itemId:field" that the person set
}

const patchLine = (m, key, patch, fields) => {
  const line = m.lines.find((l) => l.key === key);
  return { ...m, lines: m.lines.map((l) => (l.key === key ? { ...l, old: { ...l.old, ...patch } } : l)), touched: [...m.touched, ...fields.map((f) => `${line.old.id}:${f}`)] };
};
export const setField = (m, key, k, v) => patchLine(m, key, { [k]: v }, [k]);

export const canTake = (file, line, f) => {
  if (!line.old || !line.file) return false;
  const v = fileValue(file, line.file, f);
  return v !== "" && v !== value(line.old, f);
};
export const takeField = (m, file, key, f) => {
  const line = m.lines.find((l) => l.key === key);
  if (!canTake(file, line, f)) return m;
  const from = line.file;
  const patch = f === "size" ? { width: from.width, length: from.length } : { [f]: f === "logo" ? logoFull(from.logo) : from[f] };
  return patchLine(m, key, patch, [f]);
};
// a whole column at once; a bare "Logo" in the file never erases a brand name that the saved delivery already has
export const bulkLines = (m, file, f) => m.lines.filter((l) => canTake(file, l, f) && !(f === "logo" && logoBrand(l.old.logo) && logoFull(l.file.logo) === "Logo"));
export const takeColumn = (m, file, f) => bulkLines(m, file, f).reduce((x, l) => takeField(x, file, l.key, f), m);
// the brand names only: the file has a brand and the saved row has another one / none
export const brandLines = (m, file) => bulkLines(m, file, "logo").filter((l) => logoBrand(l.file.logo).trim());
export const takeBrands = (m, file) => brandLines(m, file).reduce((x, l) => takeField(x, file, l.key, "logo"), m);

export const addLine = (m, file, key) => ({
  ...m, lines: m.lines.map((l) => {
    if (l.key !== key) return l;
    const { adh, gw, nw, ...row } = l.file;
    return { ...l, added: true, old: { ...row, id: crypto.randomUUID(), ...(isAdhesive(m.head) && { adh: true, gw: gw ?? "", nw: nw ?? "" }) } };
  }),
});
export const removeLine = (m, key) => ({ ...m, lines: m.lines.map((l) => (l.key === key ? (l.added ? { ...l, added: false, old: null } : { ...l, removed: true }) : l)) });
export const restoreLine = (m, key) => ({ ...m, lines: m.lines.map((l) => (l.key === key ? { ...l, removed: false } : l)) });

const keptLines = (m) => m.lines.filter((l) => l.old && !l.removed);
export const isValid = (m) => {
  const rows = keptLines(m);
  return isRealDate(m.head.date) && !!m.head.buyer?.trim() && rows.length > 0 && rows.every(({ old: i }) => num(i.width) && num(i.length) && num(i.qty) && (!isAdhesive(m.head) || num(i.nw)));
};

// the delivery to save: same id / updatedAt as the saved one, so it is an update
export function mergedDelivery(m, saved, file) {
  const rows = keptLines(m), touched = new Set(m.touched);
  // "unknown colour / logo" is remembered by row POSITION: move it with its row, forget it for what the person set
  const unk = {};
  for (const f of ["color", "logo"]) {
    const at = []; let val;
    rows.forEach((l, k) => {
      if (touched.has(`${l.old.id}:${f}`)) return;
      const src = l.added ? file : saved;
      const item = l.added ? l.file : saved.items.find((i) => i.id === l.old.id);
      const u = src.unk?.[f];
      if (u && item[f] === u.val && u.rows.includes(src.items.indexOf(item) + 1)) { at.push(k + 1); val = u.val; }
    });
    if (at.length) unk[f] = { rows: at, val };
  }
  return {
    ...m.head, buyer: m.head.buyer.trim(), orderNo: String(m.head.orderNo || "").trim().toUpperCase(),
    unk: Object.keys(unk).length ? unk : null,
    items: rows.map((l) => ({ ...l.old, logo: logoFull(l.old.logo) })),
  };
}
export { FIELDS };
