// Customer choices of the production forms (pure functions - no React, no database).
// A production row stores the customer NAME as text (as the sheet does). The list = the customers of the system + names already written in old rows.
export const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
export const hasCJK = (s) => /[\u4e00-\u9fff]/.test(String(s || ""));
export const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim();
export const MAX_NAME = 120;

// -> [{ value, label, sub, keys, legacy }]  sorted by name, no duplicates (same name in other case / spacing / language counts as the same customer)
export function buildCustomerOptions({ customers = [], lines = [], lang = "en" }) {
  const byKey = new Map();
  const opts = [];
  customers.forEach((c) => {
    const keys = [c.nameEn, c.nameZh, c.code].map(normName).filter(Boolean);
    const o = { value: c.nameEn, label: lang === "zh" ? c.nameZh || c.nameEn : c.nameEn, sub: lang === "zh" ? (c.nameZh ? c.nameEn : "") : c.nameZh || "", keys, legacy: false };
    opts.push(o);
    keys.forEach((k) => { if (!byKey.has(k)) byKey.set(k, o); });
  });
  const used = new Map();
  lines.forEach((l) => { const v = cleanName(l?.customer); if (v) used.set(v, (used.get(v) || 0) + 1); });
  [...used.entries()].sort((a, b) => b[1] - a[1]).forEach(([v]) => {
    const k = normName(v);
    if (!k || byKey.has(k)) return;
    const o = { value: v, label: v, sub: "", keys: [k], legacy: true };
    opts.push(o);
    byKey.set(k, o);
  });
  return opts.sort((a, b) => a.label.localeCompare(b.label, lang === "zh" ? "zh" : "en", { sensitivity: "base" }));
}

// the option a typed / stored text stands for (null if none)
export const findOption = (options, text) => { const k = normName(text); return k ? options.find((o) => o.keys.includes(k)) || null : null; };

// "add a new customer" with all the checks.  deps: { getOptions(): options, save({nameEn,nameZh,code}), afterSave() }
// -> { status: "created" | "exists" | "invalid" | "error", value }
export function makeCreateCustomer({ getOptions, save, afterSave }) {
  const inflight = new Map();   // the same name pressed twice quickly is saved once
  return async (text) => {
    const name = cleanName(text);
    const k = normName(name);
    if (!k || name.length > MAX_NAME) return { status: "invalid", value: "" };
    const hit = findOption(getOptions(), name);
    if (hit) return { status: "exists", value: hit.value };
    if (inflight.has(k)) return inflight.get(k);
    const job = (async () => {
      try {
        await save({ nameEn: name, nameZh: hasCJK(name) ? name : "", code: "" });
        await afterSave();
        return { status: "created", value: name };
      } catch (e) {
        return e?.message === "EXISTS" ? { status: "exists", value: name } : { status: "error", value: "" };
      } finally { inflight.delete(k); }
    })();
    inflight.set(k, job);
    return job;
  };
}
