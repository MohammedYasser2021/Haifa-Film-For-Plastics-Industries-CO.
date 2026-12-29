import { num, CURRENCIES, logoBase, logoBrand, makeLogo, deliveryCode, normColor } from "./utils";
import { hasChinese, toEnglish } from "./translate";

// Reads a filled "Missing info" Excel file (Mr. Fu or Siham / Bessie) and works out what to change. Nothing is saved here.
const ORDER = ["order", "color", "logo", "brand", "viscosity", "thickness", "price"];
const HEADERS = { id: ["ID"], order: ["订单号", "Order No."], color: ["颜色"], logo: ["有印刷/无印刷"], brand: ["印刷品牌名"], viscosity: ["粘度"], thickness: ["厚度 (C)", "厚度 (微米)"], price: ["Unit price"], currency: ["Currency"] };

const cellText = (v) => {
  if (v && typeof v === "object") v = v.result ?? v.text ?? (v.richText ? v.richText.map((x) => x.text).join("") : "");
  return String(v ?? "").trim();
};

export function readSheet(ws) {
  const col = {};
  ws.getRow(1).eachCell((c, i) => { const h = cellText(c.value); for (const [k, names] of Object.entries(HEADERS)) if (names.includes(h)) col[k] = i; });
  if (!col.id || !(col.price || col.color)) throw new Error("NOT_MISSING_FILE");
  const kind = col.price ? "price" : "fu";
  const rows = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = { kind };
    for (const [k, i] of Object.entries(col)) row[k] = cellText(ws.getRow(r).getCell(i).value);
    if (row.id) rows.push(row);
  }
  return rows;
}

// Chinese that the word lists do not know is translated to English; the original is kept to be shown in the review
export async function translateRows(rows) {
  for (const row of rows) {
    for (const field of ["order", "color", "logo", "brand", "viscosity", "thickness"]) {
      const raw = row[field];
      if (!raw || !hasChinese(raw)) continue;
      if (field !== "brand" && field !== "order" && (WORDS[field] ? word(field, raw) : PARSE[field](raw))) continue;   // a known word: no service needed
      const en = await toEnglish(raw);
      if (en) { row[field] = en; row.original = { ...row.original, [field]: raw }; }
    }
  }
  return rows;
}

export async function readMissingFile(file) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  return readSheet(wb.worksheets[0]).map((r) => ({ ...r, file: file.name }));
}

// the person may answer in Chinese or English: every known spelling is read and saved as the app's English value
const WORDS = {
  color: { Clear: ["透明", "clear", "clearwhite", "transparent"], "Milky White": ["乳白", "奶白", "白", "milkywhite", "milkwhite", "milky", "white"], "B & W": ["黑白", "bw", "b&w", "b/w", "blackwhite", "black&white", "blackandwhite"], Blue: ["蓝", "blue"] },
  logo: { Logo: ["有印刷", "有", "印刷", "logo", "yes", "withlogo", "printed", "printing", "withprinting"], "No Logo": ["无印刷", "无", "没有", "没有印刷", "nologo", "no", "withoutlogo", "noprinting", "withoutprinting", "unprinted"] },
  viscosity: { Low: ["低粘", "低", "low", "l"], M: ["中粘", "中", "medium", "middle", "m"], H: ["高粘", "高", "high", "h"], SH: ["超高粘", "超高", "sh"], SSH: ["特高粘", "特高", "ssh"] },
};
const tidy = (v) => String(v).normalize("NFKC").trim();   // full-width letters and digits become normal ones
const word = (field, v) => {
  let k = tidy(v).toLowerCase().replace(/[\s_.-]+/g, "").replace(/黏/g, "粘");
  if (field === "color") k = k.replace(/(色|colou?r)$/, "");
  if (field === "viscosity") k = k.replace(/(性|viscosity)$/, "");
  return Object.keys(WORDS[field]).find((en) => WORDS[field][en].includes(k));
};
const PARSE = {
  order: (v) => tidy(v).toUpperCase(),
  color: (v) => word("color", v) || (/\p{L}/u.test(v) && !hasChinese(v) ? normColor(tidy(v)) : undefined),   // any other colour is kept as written
  logo: (v) => word("logo", v),
  brand: (v) => tidy(v).replace(/\s+/g, " "),
  viscosity: (v) => word("viscosity", v),
  thickness: (v) => {   // the column is in C (7C = 70 mic, 丝 is the same as C); "70 mic" or a number above 20 is already microns
    const m = /^(\d+(?:\.\d+)?)\s*(c|丝|mic|微米|um|μm)?$/i.exec(tidy(v));
    if (!m) return undefined;
    const n = Number(m[1]), mic = m[2] ? !/^(c|丝)$/i.test(m[2]) : n > 20;
    return n > 0 ? String(Math.round((mic ? n : n * 10) * 100) / 100) : undefined;
  },
};
const CUR_WORDS = { 美元: "USD", 美金: "USD", 埃及镑: "EGP", 埃镑: "EGP", 人民币: "CNY", 元: "CNY", 欧元: "EUR", 英镑: "GBP" };

const lacks = {
  color: (d, i, n) => !String(i.color || "").trim() || (d.unk?.color?.rows?.includes(n) && i.color === d.unk.color.val),
  logo: (d, i, n) => !String(i.logo || "").trim() || (d.unk?.logo?.rows?.includes(n) && i.logo === d.unk.logo.val),
  viscosity: (d, i) => !String(i.viscosity || "").trim(),
  thickness: (d, i) => !(num(i.thickness) > 0),
  brand: (d, i, n) => lacks.logo(d, i, n) || (logoBase(i.logo) === "Logo" && !logoBrand(i.logo).trim()),
};
const current = { color: (i) => i.color, logo: (i) => logoBase(i.logo), viscosity: (i) => i.viscosity, thickness: (i) => String(num(i.thickness)), brand: (i) => logoBrand(i.logo) };
const uniq = (a) => [...new Set(a.filter(Boolean))].join(" / ");

function priceChange(d, row, bad) {
  let raw = tidy(row.price);
  const written = Object.keys(CUR_WORDS).find((w) => raw.endsWith(w) || row.currency === w);
  if (written && raw.endsWith(written)) raw = raw.slice(0, -written.length).trim();
  if (!raw || raw.includes("/")) return null;   // empty, or the "a / b" we wrote ourselves
  const clean = raw.replace(/\$|\s/g, "");
  const value = /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : 0;
  const cur = /\$/.test(raw) ? "USD" : written ? CUR_WORDS[written] : row.currency.toUpperCase();
  if (!(value > 0) || (cur && !CURRENCIES.includes(cur))) { bad(`${raw} ${row.currency}`); return null; }
  const all = d.items.map((_, k) => k), empty = all.filter((k) => !(num(d.items[k].price) > 0));
  const curChanges = !!cur && cur !== d.currency;
  const old = uniq(d.items.map((i) => (num(i.price) > 0 ? `${num(i.price)} ${d.currency}` : "")));
  let rows = empty, warn = "";
  if (!empty.length) {
    if (!curChanges && d.items.every((i) => num(i.price) === value)) return null;
    rows = all; warn = "conflict";
  } else if (empty.length < all.length) warn = curChanges ? "conflict" : "partial";
  else if (!cur) warn = "currency";
  return { field: "price", value, currency: cur || d.currency, rows, old, warn };
}

export function planChanges(list, fileRows) {
  const byCode = new Map();
  list.forEach((d) => { const k = deliveryCode(d); byCode.set(k, byCode.has(k) ? null : d); });
  const changes = [], problems = [];
  for (const row of fileRows) {
    const id = row.id.toUpperCase(), d = byCode.get(id);
    if (!d) { problems.push({ id, file: row.file, type: "notFound" }); continue; }
    const add = (c) => {
      if (!c) return;
      const original = row.original?.[c.field];   // machine translations are never ticked by default
      changes.push({ ...c, ...(original && { original, warn: c.warn || "translated" }), d, id, file: row.file, slot: `${d.id}:${c.field}` });
    };
    const bad = (value) => problems.push({ id, file: row.file, type: "unreadable", value });
    if (row.kind === "price") { add(priceChange(d, row, bad)); continue; }
    for (const field of ORDER.slice(0, -1)) {
      const raw = row[field];
      if (!raw || raw.includes(" / ") || /^[-—–]+$/.test(raw)) continue;
      const value = PARSE[field](raw);
      if (!value) { bad(row.original?.[field] ? `${row.original[field]} → ${raw}` : raw); continue; }
      if (field === "order") {
        const old = String(d.orderNo || "").trim();
        if (value !== old.toUpperCase()) add({ field, value, rows: [], old, warn: old ? "conflict" : "" });
        continue;
      }
      let rows = d.items.map((_, k) => k).filter((k) => lacks[field](d, d.items[k], k + 1));
      if (field === "brand") rows = rows.filter((k) => logoBase(d.items[k].logo) === "Logo" || PARSE.logo(row.logo || "") === "Logo");
      if (rows.length) { add({ field, value, rows, old: "", warn: field === "brand" && /[\u4e00-\u9fff]/.test(value) ? "brandZh" : "" }); continue; }
      const old = uniq(d.items.map(current[field]));
      if (old && old !== value) add({ field, value, rows: d.items.map((_, k) => k), old, warn: "conflict" });
    }
  }
  // the same value twice is one change; different values for the same thing (Siham vs Bessie) must be chosen by hand
  const seen = new Map();
  for (const c of changes) if (!seen.has(`${c.slot}:${c.value}:${c.currency}`)) seen.set(`${c.slot}:${c.value}:${c.currency}`, c);
  const out = [...seen.values()];
  const count = out.reduce((m, c) => m.set(c.slot, (m.get(c.slot) || 0) + 1), new Map());
  return { changes: out.map((c, k) => ({ ...c, key: String(k), warn: count.get(c.slot) > 1 ? "files" : c.warn })), problems };
}

export function applyChanges(d, changes) {
  const next = { ...d, items: d.items.map((i) => ({ ...i })), unk: d.unk ? { ...d.unk } : d.unk };
  for (const c of [...changes].sort((a, b) => ORDER.indexOf(a.field) - ORDER.indexOf(b.field))) {
    if (c.field === "order") next.orderNo = c.value;
    if (c.field === "price") next.currency = c.currency;
    for (const k of c.rows) {
      const it = next.items[k];
      if (c.field === "logo") it.logo = c.value === "Logo" ? makeLogo("Logo", logoBrand(it.logo)) : "No Logo";
      else if (c.field === "brand") { if (logoBase(it.logo) === "Logo") it.logo = makeLogo("Logo", c.value); }
      else it[c.field] = c.value;
    }
    if (next.unk && (c.field === "color" || c.field === "logo")) delete next.unk[c.field];
  }
  if (next.unk && !Object.keys(next.unk).length) next.unk = null;
  return next;
}
