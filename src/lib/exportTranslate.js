// Translation of the DATA written into the production Excel (the headings come from sheetStyles.js).
//   to = "zh"  -> film types, customers and waste notes are written in Chinese
//   to = "en"  -> the same, in English
//   anything else ("both") -> nothing is changed
// Only text we are sure about is translated; everything else is written exactly as stored.
import { COLORS } from "./utils";
import { normName } from "./customers";

const [CLEAR, MILKY, BW, BLUE] = COLORS;
const ZH_COLOR = { [CLEAR]: "透明", [MILKY]: "乳白", [BW]: "黑白", [BLUE]: "蓝" };
const EN_FROM_ZH = Object.fromEntries(Object.entries(ZH_COLOR).map(([en, zh]) => [zh, en]));

// "B / W  logo" -> { color: "B & W", logo: true }   |   "透明印字膜" -> { color: "Clear White", logo: true }   |   unknown -> null
export function parseFilm(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const zh = raw.match(/^(透明|乳白|黑白|蓝)(印字)?膜(原膜)?$/);
  if (zh) return { color: EN_FROM_ZH[zh[1]], logo: !!zh[2] };
  const k = raw.toLowerCase().replace(/[^a-z]/g, "");
  const m = k.match(/^(clearwhite|clear|transparent|milkywhite|milkwhite|milky|bw|blackwhite|blackandwhite|blue)(nologo|logo)?$/);
  if (!m) return null;
  const c = m[1];
  const color = /^(clear|transparent)/.test(c) ? CLEAR : /^milk/.test(c) ? MILKY : c === "blue" ? BLUE : BW;
  return { color, logo: m[2] === "logo" };
}
export function filmText(text, to) {
  const f = parseFilm(text);
  if (!f) return text;
  if (to === "zh") return `${ZH_COLOR[f.color]}${f.logo ? "印字膜" : "膜"}`;
  return `${f.color} ${f.logo ? "Logo" : "No Logo"}`;
}

// customer: by name / Chinese name / code of the customer list
export function customerText(text, to, customers = []) {
  const k = normName(text);
  if (!k) return text;
  const c = customers.find((x) => [x.nameEn, x.nameZh, x.code].map(normName).includes(k));
  if (!c) return text;
  return to === "zh" ? c.nameZh || c.nameEn : c.nameEn || c.nameZh;
}

// short notes of the sheet (waste / remarks): the usual phrases + "300米" <-> "300 m"
const PHRASES = [
  ["沾边断膜", "edge-stuck film break"], ["接头浪费", "splice waste"], ["实际米数差", "actual meters short by"], ["没印好废", "scrap - poorly printed"],
  ["烂边", "damaged edge"], ["卷边", "curled edge"], ["开机", "start-up"], ["剩余", "remaining"], ["废膜", "scrap film"], ["断膜", "film break"],
];
export function noteText(text, to) {
  let s = String(text ?? "");
  if (!s.trim()) return text;
  if (to === "zh") {
    PHRASES.forEach(([zh, en]) => { s = s.replace(new RegExp(en.replace(/[-]/g, "\\-"), "gi"), zh); });
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:m|meters?|metres?)\b/gi, "$1米").replace(/(\d+(?:\.\d+)?)\s*(?:kg|KG)\b/g, "$1KG");
  } else {
    PHRASES.forEach(([zh, en]) => { s = s.split(zh).join(` ${en} `); });
    s = s.replace(/(\d+(?:\.\d+)?)\s*米/g, "$1 m").replace(/\s{2,}/g, " ").trim();
  }
  return s;
}

// -> (kind, value) => translated value ; kind: "cat" | "cust" | "text" (others are returned unchanged)
export function makeTranslator(to, customers = []) {
  if (to !== "zh" && to !== "en") return (_k, v) => v;
  return (kind, v) => {
    if (typeof v !== "string") return v;
    if (kind === "cat") return filmText(v, to);
    if (kind === "cust") return customerText(v, to, customers);
    if (kind === "note") return noteText(v, to);
    return v;
  };
}
