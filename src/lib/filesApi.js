import { supabase } from "./supabase";
import { shortName } from "./usernames";

const BUCKET = "inbox";
export const MAX_MB = 20;
export const ACCEPT = ".pdf,.xlsx,.xls,.csv,image/*";

export async function fetchFiles() {
  const { data, error } = await supabase.from("inbox_files").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  return data;
}
export async function countNewFiles() {
  const { count, error } = await supabase.from("inbox_files").select("id", { count: "exact", head: true }).eq("status", "new");
  return error ? 0 : count || 0;
}
// storage keys must be plain ASCII (Chinese file names are refused), so the real name lives in the table
export async function uploadFile(file, { note, kind, email }) {
  const ext = (file.name.match(/\.[A-Za-z0-9]{1,5}$/) || [""])[0].toLowerCase();
  const { data: { user } } = await supabase.auth.getUser();
  const path = `${user.id}/${crypto.randomUUID()}${ext}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (upErr) throw upErr;
  const { error } = await supabase.from("inbox_files").insert({ file_name: file.name, storage_path: path, mime: file.type, size: file.size, note: note?.trim() || null, kind, uploaded_by_name: shortName(email) });
  if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error; }
}
export async function fileUrl(f, download = false) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(f.storage_path, 300, download ? { download: f.file_name } : undefined);
  if (error) throw error;
  return data.signedUrl;
}
export async function setDone(f, done, email) {
  const { error } = await supabase.from("inbox_files").update({ status: done ? "done" : "new", done_at: done ? new Date().toISOString() : null, done_by_name: done ? shortName(email) : null }).eq("id", f.id);
  if (error) throw error;
}
export async function removeFile(f) {
  const { error } = await supabase.from("inbox_files").delete().eq("id", f.id);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([f.storage_path]);
}
// the photo of a delivery note: stored like an inbox file but not listed in the inbox
export async function uploadScan(file) {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error("TOO_BIG");
  const ext = (file.name.match(/\.[A-Za-z0-9]{1,5}$/) || [""])[0].toLowerCase();
  const { data: { user } } = await supabase.auth.getUser();
  const path = `${user.id}/scans/${crypto.randomUUID()}${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw error;
  return path;
}
