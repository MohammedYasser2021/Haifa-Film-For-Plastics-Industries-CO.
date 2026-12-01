import { supabase } from "./supabase";
import { isMissingTable } from "./paymentsApi";
import { normLot } from "./trace";

const T = "delivery_batches";
const fromRow = (r) => ({ id: r.id, deliveryId: r.delivery_id, lot: r.lot, stage: r.stage || "", snapshot: r.snapshot || {}, note: r.note || "", manual: !(r.snapshot && Object.keys(r.snapshot).length) });

// { map: Map(deliveryId -> [link]), missing }
export async function fetchTrace() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(T).select("*").order("created_at").range(from, from + 999);
    if (error) { if (isMissingTable(error)) return { map: new Map(), missing: true }; throw error; }
    all.push(...data);
    if (data.length < 1000) break;
  }
  const map = new Map();
  all.map(fromRow).forEach((l) => { if (!map.has(l.deliveryId)) map.set(l.deliveryId, []); map.get(l.deliveryId).push(l); });
  return { map, missing: false };
}

// replaces the batches of one delivery with `links` (same code twice = once)
export async function saveTrace(deliveryId, links) {
  const seen = new Set();
  const rows = (links || []).filter((l) => { const k = normLot(l.lot); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .map((l) => ({ delivery_id: deliveryId, lot: normLot(l.lot), stage: l.stage || null, snapshot: l.snapshot || {}, note: String(l.note || "").trim() }));
  const del = await supabase.from(T).delete().eq("delivery_id", deliveryId);
  if (del.error) throw del.error;
  if (!rows.length) return;
  const { error } = await supabase.from(T).insert(rows);
  if (error) throw error;
}
