// Translation of the DATA written into the production Excel (the headings come from sheetStyles.js).
//   to = "zh"  -> film types, customers and waste notes are written in Chinese
//   to = "en"  -> the same, in English
//   anything else ("both") -> nothing is changed
// Coating sheet (stage "coat"): film types and customers are always written in English, exactly as the head-office sheet has them.
// Only text we are sure about is translated; everything else is written exactly as stored.
// Blown-film sheet (stage "blow"): the film type is always a RAW film, so it is written the way the head-office sheet writes it:
//   zh -> 透明膜原膜 / 乳白膜原膜 / 黑白膜原膜        en -> Clear White / Milky White / B & W   (no "No Logo" - a raw blown film is never printed)
import { COLORS } from "./utils";
import { normName } from "./customers";

const [CLEAR, MILKY, BW, BLUE] = COLORS;
const ZH_COLOR = { [CLEAR]: "透明", [MILKY]: "乳白", [BW]: "黑白", [BLUE]: "蓝" };
const EN_FROM_ZH = Object.fromEntries(Object.entries(ZH_COLOR).map(([en, zh]) => [zh, en]));

// "B / W  logo" -> { color: "B & W", logo: true }   |   "透明印字膜" -> { color: "Clear White", logo: true }   |   unknown -> null
// Shorthand used on the factory floor:  C = Clear White,  B / B/W / B & W = Black & White,  milky w = Milky White
export function parseFilm(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const zh = raw.match(/^(透明|乳白|黑白|蓝)(印字)?膜(原膜)?$/);
  if (zh) return { color: EN_FROM_ZH[zh[1]], logo: !!zh[2] };
  const k = raw.toLowerCase().replace(/[^a-z]/g, "");
  const m = k.match(/^(clearwhite|clearw|clear|transparent|milkywhite|milkwhite|milkyw|milky|blackandwhite|blackwhite|bw|blue|c|b)(nologo|logo)?$/);
  if (!m) return null;
  const c = m[1];
  const color = /^(clear|transparent|c$)/.test(c) ? CLEAR : /^milk/.test(c) ? MILKY : c === "blue" ? BLUE : BW;
  return { color, logo: m[2] === "logo" };
}
// stage "blow" = raw blown film (see top of file); any other stage keeps the printing / coating wording
export function filmText(text, to, stage) {
  const f = parseFilm(text);
  if (!f) return text;
  // stage "coat": the head-office coating sheet is typed in English on the floor: Clear White / Clear White Logo / B & W / B & W Logo (no "No Logo", never Chinese) - in both header languages
  if (stage === "coat") return f.logo ? `${f.color} Logo` : f.color;
  if (stage === "blow") {
    if (to === "zh") return `${ZH_COLOR[f.color]}${f.logo ? "印字" : ""}膜原膜`;
    return f.logo ? `${f.color} Logo` : f.color;
  }
  // stage "printraw" = the RAW film column of the printing sheet: the head-office sheet writes it 透明膜原膜 / 乳白膜原膜 / 黑白膜原膜 / 印字膜原膜
  // (the output column of the same sheet keeps the printed wording 透明印字膜 ...); English keeps the Logo / No Logo wording.
  if (stage === "printraw" && to === "zh") return `${ZH_COLOR[f.color]}${f.logo ? "印字" : ""}膜原膜`;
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
  ["烂边", "damaged edge"], ["卷边", "curled edge"], ["开机", "start-up"], ["换网", "screen change"], ["剩余", "remaining"], ["废膜", "scrap film"], ["断膜", "film break"],
];
export function noteText(text, to) {
  let s = String(text ?? "");
  if (!s.trim()) return text;
  if (to === "zh") {
    PHRASES.forEach(([zh, en]) => { s = s.replace(new RegExp(en.replace(/[-]/g, "\\-"), "gi"), zh); });
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:m|meters?|metres?)\b/gi, "$1米").replace(/(\d+(?:\.\d+)?)\s*(?:kg|KG)\b/g, "$1KG").replace(/([\u4e00-\u9fff])\s+(?=\d)/g, "$1").trim();
  } else {
    PHRASES.forEach(([zh, en]) => { s = s.split(zh).join(` ${en} `); });
    s = s.replace(/(\d+(?:\.\d+)?)\s*米/g, "$1 m").replace(/\s{2,}/g, " ").trim();
  }
  return s;
}

// -> (kind, value) => translated value ; kind: "cat" | "cust" | "note" (others are returned unchanged)
export function makeTranslator(to, customers = [], stage) {
  if (to !== "zh" && to !== "en") return (_k, v) => v;
  return (kind, v) => {
    if (typeof v !== "string") return v;
    if (kind === "cat") return filmText(v, to, stage);
    if (kind === "rawcat") return filmText(v, to, "printraw");
    if (kind === "cust") return customerText(v, stage === "coat" ? "en" : to, customers);   // coating sheet: customers are written with their English names, like the head-office sheet
    if (kind === "note") return noteText(v, to);
    return v;
  };
}
