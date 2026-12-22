import { normName } from "./customers";
// "EGYPT AFRICA-ACP" is linked to "EGYPT AFRICA": everything written under it counts for the main customer.
// Applied while reading, so unlinking the name brings the old state back.
export function unify(rows, customers) {
  const map = new Map();
  customers.forEach((c) => (c.aliases || []).forEach((a) => map.set(normName(a), c)));
  if (!map.size) return rows;
  const byId = new Map(customers.map((c) => [c.id, c]));
  return rows.map((r) => {
    const c = map.get(normName(r.buyer)) || map.get(normName(byId.get(r.customerId)?.nameEn));
    return c ? { ...r, customerId: c.id, buyer: c.nameEn } : r;
  });
}
