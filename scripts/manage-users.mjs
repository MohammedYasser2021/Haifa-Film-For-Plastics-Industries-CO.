// Create / list / delete Supabase users by USERNAME (no real e-mail needed).
//
//   export SUPABASE_URL="https://xxxx.supabase.co"
//   export SUPABASE_SERVICE_ROLE_KEY="eyJ..."      # Dashboard > Project Settings > API > service_role  (SECRET - never put it in the app)
//   node scripts/manage-users.mjs list
//   node scripts/manage-users.mjs create           # creates / updates everyone in USERS below
//   node scripts/manage-users.mjs delete leo bessie old@mail.com   # delete by username or e-mail
//
// Needs:  npm i @supabase/supabase-js   (already in the project)

import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const DOMAIN = "haifa-film.app";            // must match src/lib/usernames.js

// ---- EDIT HERE: username, full name, role (owner | admin | editor | guest), password (leave "" to auto-generate) ----
const USERS = [
  { username: "mohammed",  name: "Muhammad",  role: "owner", password: "111111" },
  { username: "seham",  name: "Seham",  role: "owner", password: "222222" },
  { username: "bessie", name: "Bessie", role: "owner", password: "333333" },
  { username: "fo",     name: "Fo",     role: "admin", password: "444444" },
  { username: "leo",    name: "Leo",    role: "admin", password: "555555" },
  { username: "neao",   name: "Neao",   role: "admin", password: "666666" },
];
// -----------------------------------------------------------------------------------------------------------------------

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first."); process.exit(1); }
const sb = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const toEmail = (v) => { const s = v.trim().toLowerCase(); return s.includes("@") ? s : `${s}@${DOMAIN}`; };
const gen = () => { const ch = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; return Array.from(randomBytes(12), (b) => ch[b % ch.length]).join(""); };

async function allUsers() {
  const out = []; let page = 1;
  for (;;) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    out.push(...data.users); if (data.users.length < 200) break; page++;
  }
  return out;
}

async function setProfile(id, role, name) {
  let { error } = await sb.from("profiles").upsert({ id, role, full_name: name }, { onConflict: "id" });
  if (error) ({ error } = await sb.from("profiles").upsert({ id, role }, { onConflict: "id" }));   // table has no full_name column
  if (error) throw new Error("profiles: " + error.message);
}

const [cmd, ...args] = process.argv.slice(2);

if (cmd === "list") {
  const { data: profs } = await sb.from("profiles").select("id, role");
  const roles = new Map((profs || []).map((p) => [p.id, p.role]));
  for (const u of await allUsers()) console.log(`${(roles.get(u.id) || "none").padEnd(7)} ${u.email}`);
}

else if (cmd === "create") {
  const existing = new Map((await allUsers()).map((u) => [u.email, u]));
  const rows = [];
  for (const u of USERS) {
    const email = toEmail(u.username), password = u.password || gen();
    const meta = { full_name: u.name };
    let user = existing.get(email);
    if (user) {
      const { error } = await sb.auth.admin.updateUserById(user.id, { password, user_metadata: meta, email_confirm: true });
      if (error) { console.error(u.username, error.message); continue; }
    } else {
      const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
      if (error) { console.error(u.username, error.message); continue; }
      user = data.user;
    }
    await setProfile(user.id, u.role, u.name);
    rows.push({ username: u.username, password, role: u.role, status: existing.has(email) ? "updated" : "created" });
  }
  console.table(rows);
  console.log("Save these passwords now - they are not stored anywhere.");
}

else if (cmd === "delete") {
  if (!args.length) { console.error("Give at least one username or e-mail."); process.exit(1); }
  const byEmail = new Map((await allUsers()).map((u) => [u.email, u]));
  for (const a of args) {
    const u = byEmail.get(toEmail(a));
    if (!u) { console.log(`not found: ${a}`); continue; }
    await sb.from("profiles").delete().eq("id", u.id);
    const { error } = await sb.auth.admin.deleteUser(u.id);
    console.log(error ? `FAILED ${a}: ${error.message}` : `deleted ${u.email}`);
  }
}

else console.log("Usage: node scripts/manage-users.mjs list | create | delete <username...>");
