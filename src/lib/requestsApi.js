// Requests to the factory ("Mr. Fu, please complete these delivery notes").  Table "info_requests" (see supabase-requests.sql).
import { supabase } from "./supabase";
import { sizeLabel, invoiceOf } from "./missing";

const T = "info_requests";
const noTable = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || (/info_requests/i.test(e.message || "") && /(does not exist|schema cache|not find)/i.test(e.message || "")));
const fail = (e) => { throw noTable(e) ? new Error("NO_TABLE") : e; };

const fromRow = (r) => ({
  id: r.id, createdAt: r.created_at, deliveryId: r.delivery_id || "", label: r.label || "", status: r.status,
  snapshot: r.snapshot || {}, missing: r.missing || [], message: r.message || "",
  answers: r.answers || null, answeredAt: r.answered_at || null,
});

export async function fetchRequests() {
  const { data, error } = await supabase.from(T).select("*").order("created_at", { ascending: false }).limit(300);
  if (error) fail(error);
  return data.map(fromRow);
}

// what Mr. Fu sees about a delivery (and what the office keeps even if the delivery was not saved yet)
const snapshotOf = (e) => {
  const d = e.delivery;
  return { date: d.date, buyer: d.buyer, orderNo: d.orderNo || "", invoice: e.invoice || invoiceOf(d),
    items: d.items.map((i) => ({ size: sizeLabel(i), qty: i.qty, color: i.color || "", logo: i.logo || "", viscosity: i.viscosity || "", thickness: i.thickness || "" })) };
};
const labelOf = (e) => { const s = snapshotOf(e); return [s.invoice ? `Delivery ${s.invoice}` : "", s.buyer, s.date].filter(Boolean).join(" · "); };

// entries: [{ delivery, missing, invoice?, saved }].  A delivery that already has an OPEN request is updated, not asked twice.
export async function createRequests(entries, message) {
  const { data: open, error: e0 } = await supabase.from(T).select("id, delivery_id").eq("status", "open");
  if (e0) fail(e0);
  const byDelivery = new Map(open.filter((r) => r.delivery_id).map((r) => [r.delivery_id, r.id]));
  for (const e of entries) {
    const row = { delivery_id: e.saved ? e.delivery.id : null, label: labelOf(e), snapshot: snapshotOf(e), missing: e.missing, message };
    const old = e.saved ? byDelivery.get(e.delivery.id) : null;
    const { error } = old ? await supabase.from(T).update(row).eq("id", old) : await supabase.from(T).insert(row);
    if (error) fail(error);
  }
}

// Mr. Fu's answer (any signed-in user may answer; done in the database function so nothing else can be changed)
export async function answerRequest(id, answers) {
  const { error } = await supabase.rpc("answer_info_request", { p_id: id, p_answers: answers });
  if (error) fail(error);
}
export async function setRequestStatus(id, status) {
  const { data, error } = await supabase.from(T).update({ status }).eq("id", id).select("id");
  if (error) fail(error);
  if (!data.length) throw new Error("DENIED");
}
export async function deleteRequest(id) {
  const { data, error } = await supabase.from(T).delete().eq("id", id).select("id");
  if (error) fail(error);
  if (!data.length) throw new Error("DENIED");
}
