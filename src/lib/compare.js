// Lines the rows of the imported delivery up against the saved one, for the side by side view.
const n = (v) => Math.round((parseFloat(v) || 0) * 10000) / 10000;
export const FIELDS = (adh) => (adh ? ["gw", "nw", "thickness", "color", "logo", "viscosity", "price"] : ["size", "qty", "color", "logo", "viscosity", "thickness", "price"]);
export const value = (i, f) => (!i ? "" : f === "size" ? `${n(i.width)} × ${n(i.length)}` : ["qty", "gw", "nw", "price", "thickness"].includes(f) ? (n(i[f]) ? String(n(i[f])) : "") : String(i[f] || ""));

export function compareItems(fileItems, savedItems, adh) {
  // a file with no price at all (the paper has none) is not "different" because of the price
  const fields = FIELDS(adh).filter((f) => f !== "price" || fileItems.some((i) => n(i.price))), left = savedItems.map((item) => ({ item, used: false }));
  const pairs = fileItems.map((file) => ({ file, saved: null }));
  const same = (a, b, f) => value(a, f) === value(b, f);
  // 1) identical lines  2) same size (same weights)  3) probably the same line with a mistake in the size / weight
  const passes = [
    (a, b) => fields.every((f) => same(a, b, f)),
    (a, b) => (adh ? same(a, b, "gw") && same(a, b, "nw") : same(a, b, "size")),
    (a, b) => (adh ? same(a, b, "gw") || same(a, b, "nw") : same(a, b, "qty") && (n(a.width) === n(b.width) || n(a.length) === n(b.length))),
  ];
  for (const ok of passes) for (const p of pairs) {
    if (p.saved) continue;
    const best = left.filter((s) => !s.used && ok(p.file, s.item)).sort((x, y) => fields.filter((f) => same(p.file, y.item, f)).length - fields.filter((f) => same(p.file, x.item, f)).length)[0];
    if (best) { best.used = true; p.saved = best.item; }
  }
  const all = [...pairs, ...left.filter((s) => !s.used).map((s) => ({ file: null, saved: s.item }))];
  return all.map((p) => ({ ...p, diff: p.file && p.saved ? fields.filter((f) => !same(p.file, p.saved, f)) : [], kind: !p.saved ? "onlyFile" : !p.file ? "onlySaved" : fields.every((f) => same(p.file, p.saved, f)) ? "same" : "diff" }));
}
