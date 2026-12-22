import { fetchCustomers } from "./api";
import { unify } from "./aliases";
import { supabase } from "./supabase";
import { today as todayLocal } from "./utils";

const T = "payments";
export const METHODS = ["cash", "transfer", "cheque", "other"];
export const emptyPayment = (seed = {}) => ({ id: crypto.randomUUID(), customerId: null, buyer: "", deliveryId: "", currency: "EGP", amount: "", paidOn: todayLocal(), method: "cash", reference: "", notes: "", ...seed });

export const fromRow = (r) => ({ id: r.id, customerId: r.customer_id, buyer: r.buyer || "", deliveryId: r.delivery_id || "", currency: r.currency, amount: Number(r.amount), paidOn: r.paid_on, method: r.method, reference: r.reference || "", notes: r.notes || "", createdAt: r.created_at });
const toRow = (p) => ({ id: p.id, customer_id: p.customerId || null, buyer: String(p.buyer || "").trim(), delivery_id: p.deliveryId || null, currency: p.currency, amount: Number(p.amount), paid_on: p.paidOn, method: p.method, reference: String(p.reference || "").trim(), notes: String(p.notes || "").trim(), updated_at: new Date().toISOString() });

// { rows, missing }  - "missing" = the SQL setup has not been run yet (the rest of the app keeps working)
export const isMissingTable = (e) => ["42P01", "PGRST205", "PGRST200"].includes(e?.code);
async function readPayments() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(T).select("*").order("paid_on", { ascending: false }).range(from, from + 999);
    if (error) { if (isMissingTable(error)) return { rows: [], missing: true }; throw error; }
    all.push(...data);
    if (data.length < 1000) break;
  }
  return { rows: all.map(fromRow), missing: false };
}
export async function fetchPayments() {
  const [rows, customers] = await Promise.all([readPayments(), fetchCustomers()]);
  return unify(rows, customers);
}
export async function savePayment(p, isNew) {
  const row = toRow(p);
  const q = isNew ? supabase.from(T).insert(row) : supabase.from(T).update(row).eq("id", p.id).select("id");
  const { data, error } = await q;
  if (error) throw error;
  if (!isNew && !data.length) throw new Error("DENIED");
}
export async function deletePayment(id) {
  const { data, error } = await supabase.from(T).delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("DENIED");
}
