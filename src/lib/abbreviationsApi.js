// Abbreviations store.  Primary place = the Supabase table "abbreviations" (see supabase-abbreviations.sql).
// If that table does not exist yet, everything keeps working on this device (localStorage) until the SQL is run.
import { supabase } from "./supabase";
import { DEFAULT_ABBREVIATIONS, SECTIONS } from "../data/abbreviationsData";

const T = "abbreviations";
const LS = "abbreviationsLocal";
const SEEDED = "abbreviationsSeeded";

const fromRow = (r) => ({ id: r.id, section: r.section, zh: r.zh, en: r.en, note: r.note || "", position: r.position ?? 0 });
const missingTable = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /abbreviations/i.test(e.message || "") && /(does not exist|schema cache|not find)/i.test(e.message || ""));

const defaults = () => SECTIONS.flatMap((section) => DEFAULT_ABBREVIATIONS[section].map(([zh, en, note], i) => ({ id: crypto.randomUUID(), section, zh, en, note, position: i })));
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch { return null; } };
const writeLocal = (rows) => { try { localStorage.setItem(LS, JSON.stringify(rows)); } catch { throw new Error("SAVE"); } };

// -> { rows, local }   local = true when the database table is missing (device only)
export async function fetchAbbreviations() {
  const { data, error } = await supabase.from(T).select("*").order("position").order("created_at");
  if (error) {
    if (!missingTable(error)) throw error;
    let rows = readLocal();
    if (!rows) { rows = defaults(); writeLocal(rows); }
    return { rows, local: true };
  }
  if (!data.length && !localStorage.getItem(SEEDED)) {          // first time: load the defaults (a second device cannot duplicate them: unique section + Chinese)
    const seed = defaults().map((r) => ({ section: r.section, zh: r.zh, en: r.en, note: r.note, position: r.position }));
    const { error: e2 } = await supabase.from(T).upsert(seed, { onConflict: "section,zh", ignoreDuplicates: true });
    if (e2) throw e2;
    try { localStorage.setItem(SEEDED, "1"); } catch { /* ignore */ }
    const again = await supabase.from(T).select("*").order("position").order("created_at");
    if (again.error) throw again.error;
    return { rows: again.data.map(fromRow), local: false };
  }
  try { localStorage.setItem(SEEDED, "1"); } catch { /* ignore */ }
  return { rows: data.map(fromRow), local: false };
}

const clean = (a) => ({ section: a.section, zh: a.zh.trim(), en: a.en.trim(), note: (a.note || "").trim() });

export async function saveAbbreviation(a, local) {
  const row = clean(a);
  if (local) {
    const rows = readLocal() || [];
    if (rows.some((x) => x.section === row.section && x.zh === row.zh && x.id !== a.id)) throw new Error("EXISTS");
    if (a.id) writeLocal(rows.map((x) => (x.id === a.id ? { ...x, ...row } : x)));
    else writeLocal([...rows, { id: crypto.randomUUID(), ...row, position: rows.filter((x) => x.section === row.section).length }]);
    return;
  }
  const q = a.id ? supabase.from(T).update(row).eq("id", a.id) : supabase.from(T).insert({ ...row, position: 9999 });
  const { error } = await q;
  if (error) throw new Error(error.code === "23505" ? "EXISTS" : error.message);
}

export async function deleteAbbreviation(id, local) {
  if (local) { writeLocal((readLocal() || []).filter((x) => x.id !== id)); return; }
  const { data, error } = await supabase.from(T).delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("DENIED");
}
