// Turns the lines read from one delivery note into the fields shown above the page.
// Chinese words are matched with their usual misreadings; what each word is written as comes from the Abbreviations page ("deliveries").
import { guessCustomer } from "./customerGuess.js";

export const hasZh = (s) => /[\u3400-\u9fff]/.test(s);
const CODE = /(?<![A-Za-z])(SSH|SCH|SH|H|M)(?![A-Za-z0-9²])/g;
const codesIn = (s) => (s.replace(/\d\s*[Cc℃]/g, " ").match(CODE) || []).map((c) => (c === "SCH" ? "SSH" : c));

// The logo brand: the Latin words anywhere in the line (before, between or after the Chinese).
// Viscosity codes, units and short pieces like "5c" are not brands.
const NOT_BRAND = /^(ssh|sch|roll|rolls|sqm|mic|pcs|adh|adhesive)$/i;
const brandIn = (s) => (s.replace(/(?<=[A-Za-z-])0|0(?=[A-Za-z])/g, "O").match(/[A-Za-z][A-Za-z.&-]*/g) || [])
  .map((w) => w.replace(/(?<=[a-z])(SSH|SCH|SH|H|M)$/, ""))
  .filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 3 && !NOT_BRAND.test(w))
  .join(" ");

// Thickness "7C". By hand it is often read as "Tc" (7 -> T) or "SC" (5 -> S): accepted only right after a Chinese word.
const thickIn = (s) => {
  const found = (s.match(/(\d(?:\.\d)?)\s*[Cc℃(]/) || s.match(/[\u3400-\u9fff]\s*([TS](?:\.\d)?)\s*[Cc℃]/) || [])[1];
  return found && found.replace("T", "7").replace("S", "5");
};

// lines = [{ text, y }]  (y = height on the page, 0 top .. 1 bottom)  ->  { customer, rows: [{ brand, color, viscosity, thickness }], notes }
export function pageInfo(lines, words = {}, customers = []) {
  const en = (zh, fallback) => words[zh] || fallback;
  const rows = [], notes = new Set();

  // the customer is written just above the order number (HF...)
  const order = lines.find((l) => l.y < 0.3 && /^\W*H\s?F/i.test(l.text));
  const head = lines.filter((l) => l.y < (order ? order.y - 0.005 : 0.17));
  const written = head.some((l) => /阿拉|防拉/.test(l.text)) ? ["ALAMELDIN"]
    : [...head].reverse().map((l) => l.text.trim()).filter((t) => /^[A-Za-z][A-Za-z .&-]{2,}$/.test(t));
  const customer = guessCustomer(written, order?.text, customers);
  for (const { text, y } of lines) {
    if (/合[并在家]|后在后/.test(text)) { notes.add("Combined with another note"); continue; }
    if (!hasZh(text) || y < (order ? order.y + 0.005 : 0.17)) continue;
    const grey = /黑灰/.test(text), milk = /乳/.test(text), black = !grey && !milk && /黑|里膜|里白|墨白/.test(text);
    const arabicVer = /阿[语語話话]/.test(text), clear = !grey && !milk && !black && (arabicVer || /[透明阴重]/.test(text));
    const color = grey ? en("黑灰膜", "Grey") : milk ? en("乳白膜", "M&W") : black ? en("黑白膜", "B&W") : clear ? en("透明膜", "Clear") : "";
    const thick = thickIn(text);
    if (!color && !/膜/.test(text) && !thick) continue;                 // totals and other words: nothing to show
    const brand = /无[字元宝]/.test(text) ? en("无印刷", "No Logo") : brandIn(text);
    const word = /特特/.test(text) ? en("特特高粘", "SSH") : /特/.test(text) ? en("特高粘", "SH") : /高/.test(text) ? en("高粘", "H") : /低/.test(text) ? en("低粘", "Low") : /中/.test(text) ? en("中粘", "M") : "";
    if (/抗[刮利到]/.test(text)) notes.add(en("抗刮", "Anti-Scratch"));
    if (arabicVer) notes.add("Arabic version");
    rows.push({ y, brand, color, word, codes: codesIn(text), thickness: thick ? `${+(thick * 10).toFixed(1)} mic` : "" });
  }

  // H / SH / SSH / M written on their own beside the sizes (or just above the product) belong to that product
  for (const { text, y } of lines) {
    if (hasZh(text) || y < (order ? order.y + 0.02 : 0.17)) continue;
    for (const code of codesIn(text)) {
      const row = [...rows].reverse().find((r) => r.y - 0.07 <= y);
      if (row) row.codes.push(code);
      else rows.push({ y, brand: "", color: "", word: "", codes: [code], thickness: "" });
    }
  }
  // what is written as a code wins over the Chinese words
  return { customer, rows: rows.map(({ brand, color, word, codes, thickness }) => ({ brand, color, thickness, viscosity: [...new Set(codes)].join(", ") || word })), notes: [...notes] };
}
