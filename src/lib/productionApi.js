import { supabase } from "./supabase";
import { fromRow, toRow } from "./production";

const T = "production_entries";

// Supabase returns at most 1000 rows per request -> read page by page
export async function fetchEntries() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(T).select("*").order("entry_date", { ascending: false }).range(from, from + 999);
    if (error) throw error;
    all.push(...data);
    if (data.length < 1000) break;
  }
  return all.map(fromRow);
}

// new entry = insert ; existing entry = update, refused when somebody else changed it meanwhile (CONFLICT)
export async function saveEntry(e, isNew) {
  if (isNew) {
    const { error } = await supabase.from(T).insert(toRow(e));
    if (error) throw new Error(error.code === "23505" ? "EXISTS" : error.message);
    return;
  }
  const { data, error } = await supabase.from(T).update(toRow(e)).eq("id", e.id).eq("updated_at", e.updatedAt).select("id");
  if (error) throw new Error(error.code === "23505" ? "EXISTS" : error.message);
  if (!data.length) throw new Error("CONFLICT");
}

export async function deleteEntry(id) {
  const { data, error } = await supabase.from(T).delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data.length) throw new Error("DENIED");
}

// several days at once (chunks of 100); DENIED when the database refused every one of them (not an admin)
export async function deleteEntries(ids) {
  let done = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from(T).delete().in("id", ids.slice(i, i + 100)).select("id");
    if (error) throw error;
    done += data.length;
  }
  if (!done && ids.length) throw new Error("DENIED");
  return done;
}

// import: one record per (stage, day); an entry that carries the id of an existing day replaces it
export async function upsertEntries(entries) {
  let done = 0;
  for (let i = 0; i < entries.length; i += 50) {
    const chunk = entries.slice(i, i + 50).map(toRow);
    const { error } = await supabase.from(T).upsert(chunk, { onConflict: "stage,entry_date" });
    if (error) throw error;
    done += chunk.length;
  }
  return done;
}
