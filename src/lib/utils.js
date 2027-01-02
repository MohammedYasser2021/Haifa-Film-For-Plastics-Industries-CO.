export const SUPPLIER = "Haifa Film for Plastic Industries Co";
export const COLORS = ["Clear", "Milky White", "B & W", "Blue"];
// the colour used to be called "Clear White" (it is NOT white - "Milky White" is the white one): old saved / imported values are read as "Clear"
// COLORS are only the SUGGESTIONS: any other colour can be typed and is saved as written.
// The known spellings (English / Chinese) are still read as the four standard names, so filters and reports do not split them.
const colorKey = (c) => c.toLowerCase().replace(/[\s_\-/&+.]+/g, "");
const COLOR_ALIASES = { clearwhite: "Clear", transparent: "Clear", milkwhite: "Milky White", blackwhite: "B & W", blackandwhite: "B & W", "透明": "Clear", "乳白": "Milky White", "黑白": "B & W", "蓝": "Blue" };
export const normColor = (c) => {
  if (typeof c !== "string") return c;
  const s = c.replace(/\s+/g, " ").trim();
  const k = colorKey(s);
  return COLORS.find((x) => colorKey(x) === k) || COLOR_ALIASES[k.replace(/(色膜|色|膜)$/, "")] || s;
};
export const LOGOS = ["No Logo", "Logo"];
export const VISCOSITIES = ["Low", "M", "H", "SH", "SSH"];
export const VISCOSITY_OPTIONS = ["", ...VISCOSITIES];   // "" = nothing written on the delivery note (left empty in the monthly sheet)

// The logo field is "No Logo" | "Logo" | "Logo:Brand" (the brand name is typed by the user, e.g. "Logo:Alpha").
// logoBase = "Logo" | "No Logo" (used for the dropdown and the filters); logoBrand = the typed brand ("" if none);
// logoFull = the normalised stored value; makeLogo builds it from the dropdown + the brand text.
export const logoBase = (v) => (String(v || "").startsWith("Logo") ? "Logo" : "No Logo");
export const logoBrand = (v) => { const s = String(v || ""); return s.startsWith("Logo") ? s.replace(/^Logo\s*[:：-]?\s*/, "") : ""; };
export const logoFull = (v) => (logoBase(v) === "Logo" ? (logoBrand(v).trim() ? `Logo:${logoBrand(v).trim()}` : "Logo") : "No Logo");
export const makeLogo = (base, brand) => (base === "Logo" ? (String(brand || "").trim() ? `Logo:${brand}` : "Logo") : base === "" ? "" : "No Logo");
export const CURRENCIES = ["EGP", "USD", "CNY", "EUR", "GBP", "SAR", "AED"];

export const num = (v) => parseFloat(v) || 0;
// ADHESIVE FILM rows (i.adh = true) are priced on the NET WEIGHT (kg), not on the area: total = Net Weight x unit price.
// Every other (regular) row is unchanged:  Width x Meters x Quantity = Square Meters,  total = sqm x unit price.
export const itemSqm = (i) => (i.adh ? 0 : num(i.width) * num(i.length) * num(i.qty));
export const itemTotal = (i) => (i.adh ? num(i.nw) * num(i.price) : itemSqm(i) * num(i.price));
export const isAdhesive = (d) => d.kind === "adhesive";
// OPTIONAL and rare: a delivery whose paper total is not in m2 (e.g. a weight in kg).
// measure = "m" (default) | "other";  unitName = "kg" ...;  measureTotal = the number written on the paper.
// Such a delivery adds no m2 to the lists/reports; its own number is shown instead.
// (an Adhesive Film delivery is also "other": its paper total is the net weight in kg, it adds no m2)
export const isOther = (d) => d.measure === "other" || isAdhesive(d);
export const otherLabel = (d) => String(d.unitName || "").trim() || (isAdhesive(d) ? "kg" : "");
export const totals = (d) => ({
  qty: d.items.reduce((s, i) => s + num(i.qty), 0),
  sqm: isOther(d) ? 0 : d.items.reduce((s, i) => s + itemSqm(i), 0),
  other: isAdhesive(d) ? d.items.reduce((s, i) => s + num(i.nw), 0) : isOther(d) ? num(d.measureTotal) : 0,
  gw: isAdhesive(d) ? d.items.reduce((s, i) => s + num(i.gw), 0) : 0,
  nw: isAdhesive(d) ? d.items.reduce((s, i) => s + num(i.nw), 0) : 0,
  total: d.items.reduce((s, i) => s + itemTotal(i), 0),
});
export const emptyItem = () => ({ id: crypto.randomUUID(), color: COLORS[0], logo: LOGOS[0], viscosity: "M", thickness: "", width: "", length: "", qty: "", price: "" });
export const emptyDelivery = () => ({
  kind: "regular", id: crypto.randomUUID(), buyer: "", orderNo: "", date: localISO(),
  currency: "EGP", items: [emptyItem()], notes: "", receiver: "", measure: "m", unitName: "", measureTotal: "", product: "", sheet: null,
});

export const plain = (v) => String(+Number(v).toFixed(4));            // 12437.5
export const money = (v, dec = 2) => Number(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const cnDate = (iso) => { const [, m, d] = iso.split("-"); return `${+m}月${+d}日`; };

// groups consecutive identical rows (color/logo/viscosity/thickness) -> used for merged cells like the original sheet
export const specSpans = (items) => {
  const key = (i) => [i.color, logoFull(i.logo), i.viscosity, i.thickness].join("|");
  const spans = items.map(() => 0);
  let start = 0;
  items.forEach((it, idx) => {
    if (idx > 0 && key(it) === key(items[idx - 1])) spans[start]++;
    else { start = idx; spans[idx] = 1; }
  });
  return spans;
};

// merges consecutive identical values of ONE column (each column merges on its own, like the original Excel)
export const colSpans = (items, key) => {
  const spans = items.map(() => 0);
  let start = 0;
  items.forEach((it, idx) => {
    const v = (x) => (key === "logo" ? logoFull(x.logo) : String(x[key]));
    if (idx > 0 && v(it) === v(items[idx - 1])) spans[start]++;
    else { start = idx; spans[idx] = 1; }
  });
  return spans;
};
export const SPEC_COLS = ["color", "logo", "viscosity", "thickness"];

// Chinese names of the option values (also used by the language switch of the app)
export const ZH_OPT = { Clear: "透明", "Clear White": "透明", "Milky White": "乳白", "B & W": "黑白", Blue: "蓝色", "No Logo": "无印刷", Logo: "有印刷", Low: "低粘", M: "中粘", H: "高粘", SH: "超高粘", SSH: "特高粘" };
export const ZH_CUR = { EGP: "埃及镑", USD: "美元", CNY: "人民币", EUR: "欧元", GBP: "英镑", SAR: "沙特里亚尔", AED: "迪拉姆" };
export const optText = (v, lang = "en") => (lang === "zh" ? ZH_OPT[v] || v : v);
export const curText = (v, lang = "en") => (lang === "zh" ? ZH_CUR[v] || v : v);
const EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const AR_MON = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const dateText = (iso, lang = "en") => { const [y, m, d] = iso.split("-").map(Number); if (lang === "ar") return `${d} ${AR_MON[m - 1]} ${y}`; return lang === "zh" ? `${m}月${d}日` : `${d} ${EN_MON[m - 1]} ${y}`; };

// the text of one spec cell in a delivery sheet (Excel / PDF), in the chosen language
export const specText = (it, key, lang = "en") => {
  if (key === "thickness" && !(num(it.thickness) > 0)) return "";   // not known yet: leave the cell empty, not "0 mic"
  if (key === "thickness") return lang === "zh" ? `${it.thickness} 微米` : `${it.thickness} mic`;
  if (key === "logo") { const b = logoBrand(it.logo).trim(); return b ? `${optText("Logo", lang)}\n${b}` : optText(logoBase(it.logo), lang); }
  return optText(it[key], lang);
};

export const fmt = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
// today in the LOCAL time zone (toISOString() is UTC: in Egypt, between 00:00 and 02:00/03:00 it still gives YESTERDAY)
export const localISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const today = () => localISO();
// our working week runs Saturday -> Thursday: the ISO date of the Saturday that started the current week (on a Saturday: today)
export const weekStartISO = (d = new Date()) => localISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 1) % 7)));
// short readable ID of a delivery (the first 8 characters of its unique id): shown in the lists, the forms and the Missing-info Excel files
export const deliveryCode = (d) => String(d?.id ?? "").replace(/-/g, "").slice(0, 8).toUpperCase();
// a real calendar date written YYYY-MM-DD (rejects 2026-02-30, 2026-13-01 ...)
export const isRealDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };

export const duplicateDelivery = (d) => ({
  ...d, id: crypto.randomUUID(), orderNo: "", scanPath: "", date: today(), notes: "", receiver: "", measureTotal: "", sheet: null, unk: null, updatedAt: undefined, createdAt: undefined,
  items: d.items.map((i) => ({ ...i, id: crypto.randomUUID() })),
});

export function sortList(list, { key, dir }) {
  const val = (d) => {
    if (key === "date") return d.date;
    if (key === "added") return d.createdAt || "";
    if (key === "buyer") return d.buyer.toLowerCase();
    if (key === "orderNo") return d.orderNo;
    return totals(d)[key];
  };
  const m = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
    return c ? c * m : (b.createdAt || "").localeCompare(a.createdAt || "");
  });
}

export const COMPANY_SHORT = "Haifa Film";
export const COMPANY_SUB = "for Plastic Industries Co";

// the optional measure is kept inside the notes column (no database change): a hidden last line  [[hf:{"measure":"other","unitName":"kg","total":1445.4}]]
const META_RE = /\n?\[\[hf:(\{.*?\})\]\]\s*$/s;
export function parseNotes(raw) {
  const text = String(raw || "");
  const m = text.match(META_RE);
  if (!m) return { notes: text, meta: {} };
  let meta = {};
  try { meta = JSON.parse(m[1]) || {}; } catch { meta = {}; }
  return { notes: text.replace(META_RE, ""), meta };
}
export function composeNotes(d) {
  const text = String(d.notes || "").replace(META_RE, "");
  const meta = {};
  if (isAdhesive(d)) {                                                          // Adhesive Film: kg on the paper = sum of the net weights; GW / NW of every row are kept by row position
    meta.type = "adhesive"; meta.measure = "other"; meta.unitName = "kg";
    meta.total = +d.items.reduce((s, i) => s + num(i.nw), 0).toFixed(4);
    meta.adh = d.items.map((i) => [num(i.gw), num(i.nw)]);
  } else if (isOther(d)) {
    meta.measure = "other";
    if (otherLabel(d)) meta.unitName = otherLabel(d);
    if (String(d.measureTotal ?? "").trim() !== "") meta.total = num(d.measureTotal);
  }
  if (String(d.product || "").trim()) meta.product = String(d.product).trim();   // product name written on the note / in the warehouse sheet (e.g. "KEMET乳白膜")
  if (d.unk && Object.keys(d.unk).length) meta.unk = d.unk;                    // colour / logo the note did not say (saved as a placeholder): { color: { rows: [1,2], val: "Clear" } }
  if (d.scanPath) meta.scan = d.scanPath;
  if (d.sheet) meta.sheet = d.sheet;                                           // totals written on the paper when they differ from the rows (used only by the monthly sheet)
  return Object.keys(meta).length ? `${text}\n[[hf:${JSON.stringify(meta)}]]` : text;
}

// notes that are printed / exported: the automatic "Imported: ..." line added by the import is never shown on a PDF or an Excel sheet
export const exportNotes = (d) => String(d?.notes || "").split("\n").filter((l) => !/^\s*Imported:/i.test(l)).join("\n").trim();
