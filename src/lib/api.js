import { supabase } from "./supabase";
import { num, parseNotes, composeNotes, normColor } from "./utils";
import { unify } from "./aliases";

const fromRow = (r) => {
  const { notes, meta } = parseNotes(r.notes);
  const adhesive = meta.type === "adhesive";   // Adhesive Film delivery (priced on net weight); older records have no such flag and stay regular
  return {
  kind: adhesive ? "adhesive" : "regular",
  measure: adhesive || meta.measure === "other" || meta.unit === "kg" ? "other" : "m", unitName: adhesive ? "kg" : meta.unitName ?? (meta.unit === "kg" ? "kg" : ""), measureTotal: meta.total ?? meta.kg ?? "",
  product: meta.product ?? "", sheet: meta.sheet ?? null, unk: meta.unk ?? null,
  id: r.id, buyer: r.buyer, customerId: r.customer_id, orderNo: r.order_no, date: r.delivery_date, currency: r.currency,
  notes, receiver: r.receiver, updatedAt: r.updated_at, createdAt: r.created_at, scanPath: meta.scan ?? r.scan_path,
  items: [...(r.delivery_items || [])].sort((a, b) => a.position - b.position).map((i, idx) => ({
    id: i.id, color: normColor(i.color), logo: i.logo, viscosity: i.viscosity,
    thickness: i.thickness, width: i.width, length: i.length, qty: i.qty, price: i.price,
    ...(adhesive && { adh: true, gw: meta.adh?.[idx]?.[0] ?? "", nw: meta.adh?.[idx]?.[1] ?? "" }),   // gross / net weight of the row (kept in the notes meta, by row position)
  })),
  };
};

// the database returns a limited number of rows per request (1000 by default), so we read page after page until nothing is left
export async function fetchDeliveries() {
  const all = [], customers = await fetchCustomers();
  for (;;) {
    const { data, error } = await supabase.from("deliveries").select("*, delivery_items(*)")
      .order("delivery_date", { ascending: false }).order("created_at", { ascending: false }).order("id")
      .range(all.length, all.length + 999);
    if (error) throw error;
    if (!data.length) return unify(all.map(fromRow), customers);
    all.push(...data);
  }
}

// header + rows are saved in ONE database transaction (see supabase-save-fn.sql)
export async function saveDelivery(d, isNew) {
  const payload = {
    id: d.id, is_new: isNew, updated_at: d.updatedAt || null,
    buyer: d.buyer, customer_id: d.customerId || null, order_no: d.orderNo, date: d.date, currency: d.currency, notes: composeNotes(d), receiver: d.receiver,
    items: d.items.map((i) => ({
      color: normColor(i.color), logo: i.logo, viscosity: i.viscosity,
      thickness: num(i.thickness), width: num(i.width), length: num(i.length), qty: num(i.qty), price: num(i.price),
    })),
  };
  const { error } = await supabase.rpc("save_delivery", { p: payload });
  if (error) throw error;
}

export async function deleteDelivery(id) {
  const { data, error } = await supabase.from("deliveries").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("DENIED");
}

// several deliveries at once (the items are removed with them); returns how many were really deleted
export async function deleteDeliveries(ids) {
  let done = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("deliveries").delete().in("id", ids.slice(i, i + 100)).select("id");
    if (error) throw error;
    done += data.length;
  }
  if (!done && ids.length) throw new Error("DENIED");
  return done;
}

// ---------- customers ----------
const toCustomer = (r) => ({ id: r.id, nameEn: r.name_en, nameZh: r.name_zh || "", code: r.code || "", aliases: r.aliases || [] });
export async function fetchCustomers() {
  const { data, error } = await supabase.from("customers").select("*").order("name_en");
  if (error) throw error;
  return data.map(toCustomer);
}
export async function saveCustomer(c) {
  const row = { name_en: c.nameEn.trim(), name_zh: c.nameZh.trim(), code: c.code.trim().toUpperCase() };
  // needs supabase-customer-aliases.sql; only sent when there is something to write
  if (c.aliases?.length || c.hadAliases) row.aliases = (c.aliases || []).map((a) => a.trim()).filter(Boolean);
  const q = c.id ? supabase.from("customers").update(row).eq("id", c.id) : supabase.from("customers").insert(row);
  const { error } = await q;
  if (error) throw new Error(error.code === "23505" ? "EXISTS" : error.message);
}
export async function deleteCustomer(id) {
  const { data, error } = await supabase.from("customers").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("DENIED");
}
