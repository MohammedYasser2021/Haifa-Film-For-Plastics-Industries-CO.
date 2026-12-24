// Which customer of the system is on this note: by the code inside the order number (HFALM2026... -> ALM),
// otherwise by the name written above it (the closest one in the list, small reading mistakes allowed).
const clean = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}
const likeness = (a, b) => (a && b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);

export function guessCustomer(written, orderNo, customers = []) {
  const code = (clean(orderNo).match(/^h?f([a-z]{2,5})/) || [])[1];
  const byCode = code && customers.find((c) => clean(c.code).replace(/^hf/, "") === code);
  if (byCode) return byCode.nameEn;
  // without the customer list, only a name of a reasonable length is believed
  if (!customers.length) return written.find((t) => clean(t).length >= 4) || "";
  let best = "", score = 0.69;
  for (const t of written)
    for (const c of customers)
      for (const name of [c.nameEn, c.nameZh]) {
        const s = likeness(clean(t), clean(name));
        if (s > score) { score = s; best = c.nameEn; }
      }
  return best;
}
