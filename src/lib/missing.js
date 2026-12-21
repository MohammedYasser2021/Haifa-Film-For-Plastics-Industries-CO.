import { num, optText, COLORS, VISCOSITIES, logoBase, logoBrand, makeLogo, dateText, itemSqm } from "./utils";

// ---------------------------------------------------------------------------------------------------------------------------
// "What is missing on this delivery note?"  +  the message that asks the factory (Mr. Fu) for it.
//
// A delivery is missing information when the handwritten note did not say it:
//   order      the order number
//   color      Clear / Milky White / B & W / Blue
//   logo       Logo or No Logo
//   brand      the Logo brand name (only asked when the row says "Logo" without a name)
//   viscosity  Low / M / H / SH / SSH
//   thickness  microns
// Price / currency are NOT asked from the factory (they are the office's own data).
// ---------------------------------------------------------------------------------------------------------------------------

export const MISS_FIELDS = ["order", "color", "logo", "brand", "viscosity", "thickness"];

// who we ask (the phone can be changed on screen; the choice is remembered on that device)
export const FU = { name: "Mr. Fu", phone: "01098651775", username: "fo" };
// who is asked for what:  "fu" = the factory (details written on the note),  "price" = Mrs. Siham (the unit price, which the factory never knows)
export const RECIPIENTS = { fu: { name: "Mr. Fu", phone: FU.phone }, price: { name: "Ms. Siham", phone: "01015059171" } };
// the unit-price message goes to Ms. Siham AND to Bessie (same message, two WhatsApp chats)
export const PRICE_ALSO = { key: "bessie", name: "Ms. Bessie", phone: "8613677648374" };
RECIPIENTS[PRICE_ALSO.key] = { name: PRICE_ALSO.name, phone: PRICE_ALSO.phone };
export const getPhone = (who) => { try { return localStorage.getItem(`phone_${who}`) || RECIPIENTS[who].phone; } catch { return RECIPIENTS[who].phone; } };
export const setPhone = (who, v) => { try { localStorage.setItem(`phone_${who}`, v); } catch { /* ignore */ } };

// the invoice number the factory wrote on the paper is kept in the notes ("Invoice 0051")
export const invoiceOf = (d) => (String(d?.notes || "").match(/invoice\s*(?:no\.?|#)?\s*[:.]?\s*([A-Za-z0-9-]+(?:\s*\+\s*[A-Za-z0-9-]+)*)/i) || [])[1] || "";   // "Invoice 0055 + 0059" -> "0055 + 0059"

// "1240x800" - the same way the factory writes the line on the paper
export const sizeLabel = (i) => {
  if (i.size) return i.size;   // already a label (a saved request keeps the lines as text)
  const w = num(i.width), l = num(i.length);
  if (!w && !l) return "?";
  return `${w < 10 ? Math.round(w * 1000) : w}x${l || "?"}`;
};
// the lines a field is missing on, e.g. "1240x800, 1240x650 +2"; "" = every line
export const rowsText = (d, rows, max = 4) => {
  if (!rows?.length) return "";
  const s = [...new Set(rows.map((n) => sizeLabel(d.items[n - 1] || {})))];
  return s.length > max ? `${s.slice(0, max).join(", ")} +${s.length - max}` : s.join(", ");
};

// flagsPerItem: [Set(field, ...)] one per row.  -> [{ field, rows: [1-based row numbers] }]   rows = [] means "every row"
export function summarize(orderMissing, flagsPerItem) {
  const out = [];
  if (orderMissing) out.push({ field: "order", rows: [] });
  const n = flagsPerItem.length;
  for (const f of MISS_FIELDS.slice(1)) {
    const rows = flagsPerItem.map((s, i) => (s.has(f) ? i + 1 : 0)).filter(Boolean);
    if (rows.length) out.push({ field: f, rows: [] });   // asked for the WHOLE delivery, never row by row
  }
  return out;
}

// a delivery that is already saved
export function missingOfDelivery(d) {
  const noOrder = !String(d.orderNo || "").trim();
  const flags = d.items.map((i, idx) => {
    const s = new Set();
    const n = idx + 1, u = d.unk || {};
    if (!String(i.color || "").trim() || (u.color?.rows?.includes(n) && i.color === u.color.val)) s.add("color");
    const lg = String(i.logo || "").trim();
    if (!lg || (u.logo?.rows?.includes(n) && lg === u.logo.val)) s.add("logo"); else if (logoBase(lg) === "Logo" && !logoBrand(lg).trim()) s.add("brand");
    if (!String(i.viscosity || "").trim()) s.add("viscosity");
    if (!(num(i.thickness) > 0)) s.add("thickness");
    return s;
  });
  return summarize(noOrder, flags);
}

// ---------------------------------------------------------------------------------------------------------------------------
// the message to Mr. Fu: Chinese only (he reads Chinese);  the message to Ms. Siham: English
// ---------------------------------------------------------------------------------------------------------------------------
const ASK = {
  order: "订单号",
  color: "颜色（透明 / 乳白 / 黑白 / 蓝）",
  logo: "有印刷还是无印刷",
  brand: "印刷品牌名",
  viscosity: "粘度（低粘 / 中粘 / 高粘 / 超高粘 / 特高粘）",
  thickness: "厚度（微米）",
};
const HEAD = "Mr. Fu 您好，";
const INTRO = "下面的发货单缺少信息，请补充：";
const REMIND_INTRO = "提醒：下面的发货单我之前已经询问过，仍然缺少信息，请尽快补充：";
const REPLY = "请直接回复此消息。";
const THANKS = "谢谢！";

function block(e, n) {
  const d = e.delivery;
  const inv = e.invoice || invoiceOf(d);
  const who = [inv ? `发货单 ${inv}` : "发货单", d.date ? dateText(d.date, "zh") : "", d.buyer, d.orderNo].filter(Boolean).join(" | ");
  const lines = e.missing.map((m) => {
    const rows = rowsText(d, m.rows);
    return `   - ${ASK[m.field]}${rows ? `  [${rows}]` : ""}`;
  });
  return `*${n}) ${who}*\n${lines.join("\n")}\n`;
}

// entries: [{ delivery, missing, invoice? }]  ->  one or more messages (a long list is cut at a delivery boundary so the WhatsApp link stays short enough)
export function buildMessages(entries, { url = "", maxEncoded = 3500, reminder = false } = {}) {
  if (!entries.length) return [];
  const blocks = entries.map((e, i) => block(e, i + 1));
  const head = () => `${HEAD}\n${reminder ? REMIND_INTRO : INTRO}\n\n`;
  const foot = `\n${REPLY}${url ? `\n${url}` : ""}\n${THANKS}`;
  const enc = (arr) => encodeURIComponent(head() + arr.join("\n") + foot).length;
  const groups = [];
  let cur = [];
  for (const b of blocks) {
    if (cur.length && enc([...cur, b]) > maxEncoded) { groups.push(cur); cur = []; }
    cur.push(b);
  }
  if (cur.length) groups.push(cur);
  return groups.map((g, i) => head() + g.join("\n") + foot);
}

// 01098651775 (Egyptian mobile, written locally) -> 201098651775 ; numbers that already have a country code are kept
export function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `20${d.slice(1)}`;
  return d;
}
export const waLink = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------------------------------------------------------------------
// the answers of Mr. Fu -> the delivery.  answers = { order, color, logo, brand, viscosity, thickness }  (only the filled ones are used)
// Only rows that were asked about are changed.  Returns { delivery, changed } (nothing is saved here).
// ---------------------------------------------------------------------------------------------------------------------------
export function applyAnswers(d, missing, a) {
  const next = { ...d, items: d.items.map((i) => ({ ...i })) };
  let changed = 0;
  const rowsOf = (f) => { const m = missing.find((x) => x.field === f); return m ? (m.rows.length ? m.rows : next.items.map((_, i) => i + 1)) : []; };
  const each = (f, fn) => rowsOf(f).forEach((n) => { const it = next.items[n - 1]; if (it && fn(it)) changed++; });
  const set = (it, k, v) => { if (it[k] === v) return false; it[k] = v; return true; };

  const order = String(a.order || "").trim().toUpperCase();
  if (order && missing.some((m) => m.field === "order")) { next.orderNo = order; changed++; }
  if (COLORS.includes(a.color)) each("color", (it) => set(it, "color", a.color));
  if (VISCOSITIES.includes(a.viscosity)) each("viscosity", (it) => set(it, "viscosity", a.viscosity));
  if (num(a.thickness) > 0) each("thickness", (it) => set(it, "thickness", String(num(a.thickness))));

  const brand = String(a.brand || "").replace(/\s+/g, " ").trim();
  if (a.logo === "No Logo") each("logo", (it) => set(it, "logo", "No Logo"));
  else if (a.logo === "Logo") each("logo", (it) => set(it, "logo", makeLogo("Logo", brand)));
  if (brand && a.logo !== "No Logo") each("brand", (it) => (logoBase(it.logo) === "Logo" ? set(it, "logo", makeLogo("Logo", brand)) : false));
  if (next.unk) {   // what was answered is not "unknown" any more
    const u = { ...next.unk };
    if (COLORS.includes(a.color)) delete u.color;
    if (a.logo === "Logo" || a.logo === "No Logo") delete u.logo;
    next.unk = Object.keys(u).length ? u : null;
  }
  return { delivery: next, changed };
}

// ---------------------------------------------------------------------------------------------------------------------------
// the UNIT PRICE (asked from Ms. Siham, in English): a delivery without a price has a total of 0
// ---------------------------------------------------------------------------------------------------------------------------
export function missingPrice(d) {
  const rows = d.items.map((i, k) => (num(i.price) > 0 ? 0 : k + 1)).filter(Boolean);
  return rows.length ? [{ field: "price", rows: [] }] : [];   // one unit price for the whole delivery
}
// everything a delivery lacks (details of the note + the price) - used for the sign in the deliveries list
export const missingAll = (d) => [...missingOfDelivery(d), ...missingPrice(d)];

// colour and logo of a delivery (the price depends on them); "?" when the note did not say it
export function colorLogo(d) {
  const miss = missingOfDelivery(d).map((m) => m.field);
  const join = (get) => [...new Set(d.items.map(get).filter(Boolean))].join(" / ") || "?";
  return {
    color: miss.includes("color") ? "?" : join((i) => optText(i.color, "en")),
    logo: miss.includes("logo") ? "?" : join((i) => [optText(logoBase(i.logo), "en"), logoBrand(i.logo)].filter(Boolean).join(" ")),
  };
}

function priceBlock(e, n) {
  const d = e.delivery;
  const inv = e.invoice || invoiceOf(d);
  const who = [inv ? `Delivery ${inv}` : "Delivery", d.date ? dateText(d.date, "en") : "", d.buyer, d.orderNo].filter(Boolean).join(" | ");
  const kg = d.kind === "adhesive";
  const sqm = d.items.reduce((s, i) => s + itemSqm(i), 0), rolls = d.items.reduce((s, i) => s + num(i.qty), 0);
  const size = kg ? "" : `Total: ${Math.round(sqm).toLocaleString("en-US")} sqm / ${rolls} rolls`;
  const rows = rowsText(d, e.missing[0]?.rows);
  const { color, logo } = colorLogo(d);
  return `*${n}) ${who}*\n${size ? `   - ${size}\n` : ""}   - Color: ${color}\n   - Logo: ${logo}\n   - Unit price per ${kg ? "kg" : "sqm"} + currency${rows ? `  [${rows}]` : ""}\n`;
}
export function buildPriceMessages(entries, { url = "", maxEncoded = 3500, name = RECIPIENTS.price.name, reminder = false } = {}) {
  if (!entries.length) return [];
  const blocks = entries.map((e, i) => priceBlock(e, i + 1));
  const head = () => `Hello ${name},\n${reminder ? "Reminder: I am still waiting for the unit price of these deliveries:" : "I need the unit price for these deliveries:"}\n\n`;
  const foot = `\nPlease reply here with the prices.${url ? `\n${url}` : ""}\nThank you!`;
  const enc = (arr) => encodeURIComponent(head() + arr.join("\n") + foot).length;
  const groups = [];
  let cur = [];
  for (const b of blocks) {
    if (cur.length && enc([...cur, b]) > maxEncoded) { groups.push(cur); cur = []; }
    cur.push(b);
  }
  if (cur.length) groups.push(cur);
  return groups.map((g, i) => head() + g.join("\n") + foot);
}
