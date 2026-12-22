// The log of what was asked from Mr. Fu ("fu") and from Siham / Bessie ("price"): when it was first sent, when it was last sent
// (a reminder) and how many times. A delivery is "waiting" while it has an open log AND still lacks what was asked.
import { supabase } from "./supabase";

const T = "ask_log";
const DAY = 86400000;
const noTable = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || (/ask_log/i.test(e.message || "") && /(does not exist|schema cache|not find)/i.test(e.message || "")));
const fail = (e) => { throw noTable(e) ? new Error("NO_TABLE") : e; };

export const LATE_DAYS = 2;     // from here the answer is late: shown in amber and ticked in the reminder list
export const URGENT_DAYS = 5;   // red

const fromRow = (r) => ({ id: r.id, deliveryId: r.delivery_id, who: r.who, label: r.label, missing: r.missing || [], status: r.status, firstAt: r.first_sent_at, lastAt: r.last_sent_at, count: r.send_count });

export async function fetchAsks() {
  const { data, error } = await supabase.from(T).select("*").eq("status", "open").order("first_sent_at", { ascending: true }).limit(2000);
  if (error) fail(error);
  return data.map(fromRow);
}

// Called when a message is sent (WhatsApp link, copy or Excel). entries: [{ delivery, missing, saved, ... }].
// An open ask for the same delivery and person is updated (that is the reminder); a second click within 10 minutes (the next part of a long message) is not counted again.
export async function logAsks(entries, who, label) {
  const saved = entries.filter((e) => e.saved && e.delivery?.id);
  if (!saved.length) return;
  const { data: open, error: e0 } = await supabase.from(T).select("id, delivery_id, send_count, last_sent_at").eq("who", who).eq("status", "open");
  if (e0) fail(e0);
  const byDelivery = new Map(open.map((r) => [r.delivery_id, r]));
  const now = new Date().toISOString();
  for (const e of saved) {
    const old = byDelivery.get(e.delivery.id);
    const row = { delivery_id: e.delivery.id, who, label: label(e), missing: e.missing };
    let res;
    if (!old) res = await supabase.from(T).insert(row);
    else if (Date.now() - new Date(old.last_sent_at).getTime() < 600000) res = await supabase.from(T).update({ missing: e.missing }).eq("id", old.id);
    else res = await supabase.from(T).update({ ...row, last_sent_at: now, send_count: old.send_count + 1 }).eq("id", old.id);
    if (res.error) fail(res.error);
  }
}

// "it was never really sent" / "no need to wait for it any more"
export async function cancelAsk(id) {
  const { error } = await supabase.from(T).update({ status: "cancelled" }).eq("id", id);
  if (error) fail(error);
}

// the same for many at once ("stop waiting for all" / for one day)
export async function cancelAsks(ids) {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from(T).update({ status: "cancelled" }).in("id", ids.slice(i, i + 100));
    if (error) fail(error);
  }
}

export const daysSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / DAY));
export const lateLevel = (iso) => { const d = daysSince(iso); return d >= URGENT_DAYS ? "urgent" : d >= LATE_DAYS ? "late" : "ok"; };
