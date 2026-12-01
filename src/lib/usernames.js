// Staff log in with a plain username. Supabase Auth still needs an e-mail, so we
// quietly store "<username>@haifa-film.app" (no mail is ever sent to it).
// If someone types a real e-mail (contains "@") it is used as it is, so existing accounts keep working.
export const USER_DOMAIN = "haifa-film.app";
export const toEmail = (v) => { const s = String(v || "").trim().toLowerCase(); return s.includes("@") ? s : `${s}@${USER_DOMAIN}`; };
export const shortName = (email) => (email && email.endsWith(`@${USER_DOMAIN}`) ? email.slice(0, -USER_DOMAIN.length - 1) : email || "");
