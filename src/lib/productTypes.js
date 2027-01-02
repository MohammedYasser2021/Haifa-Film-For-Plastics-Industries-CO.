// Film colours and product types for the production forms.
// SOURCE OF TRUTH = the INFO sheet (Info.xlsx):  Color = Clear / B&W / Milky-white / Blue (透明膜 / 黑白膜 / 乳白膜 / 蓝膜),  Logo = Logo | No Logo.
// The same four colours and two logo values already live in lib/utils.js (COLORS, LOGOS - used by the delivery lists), so they are imported, never retyped.
import { COLORS, LOGOS, ZH_OPT } from "./utils";
import { AR_OPT } from "./arTerms";

// Chinese names exactly as written in INFO
export const FILM_ZH = { Clear: "透明膜", "Clear White": "透明膜", "Milky White": "乳白膜", "B & W": "黑白膜", Blue: "蓝膜" };

// OUTPUT PRODUCT TYPE and RAW FILM TYPE = every colour x { Logo, No Logo }   ->  "Clear Logo", "Clear No Logo", ...
// (the raw film can be printed - Logo - or plain - No Logo - exactly like the output product, so both lists are the same)
const LOGO_ORDER = [...LOGOS].sort((a, b) => (a === "Logo" ? -1 : b === "Logo" ? 1 : 0));   // Logo first, then No Logo
export const OUTPUT_PRODUCT_TYPES = COLORS.flatMap((color) =>
  LOGO_ORDER.map((logo) => ({ value: `${color} ${logo}`, color, logo, en: `${color} ${logo}`, zh: `${FILM_ZH[color] || color} · ${ZH_OPT[logo] || logo}` })));
export const RAW_FILM_TYPES = OUTPUT_PRODUCT_TYPES;

// options for the dropdown component  { value, label, sub }  (label in the screen language, sub = the other language)
export const typeOptions = (list, lang) => list.map((x) => ({ value: x.value, label: lang === "zh" ? x.zh : lang === "ar" ? `${AR_OPT[x.color] || x.color} · ${AR_OPT[x.logo] || x.logo}` : x.en, sub: lang === "zh" ? x.en : x.zh }));

// old free-text values ("Clear White Logo", "B/W LOGO") are never rewritten; this only tells whether a stored text equals a listed option
const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "").replace(/^clearwhite/, "clear");   // old "Clear White ..." = "Clear ..."
export const matchType = (list, text) => { const k = key(text); return k ? list.find((x) => key(x.value) === k) || null : null; };
