import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import cjk from "../assets/fonts/NotoSansSC-Quote.ttf?url";
import logo from "../assets/logo.png";
import regular from "../assets/fonts/Cairo-Regular.ttf?url";
import bold from "../assets/fonts/Cairo-Bold.ttf?url";
import { PHONES, EMAIL } from "./quote";
import { totals, itemTotal, itemSqm, money, num, plain, specText, logoBase, logoBrand } from "./utils";

const L = {
  en: { title: "QUOTATION", to: "Prepared for", no: "Quotation No.", date: "Date", h: ["Specification", "Size", "Rolls", "Quantity", "Unit price", "Amount"], mic: "mic", sqm: "m²", kg: "kg", printed: "Printed", plain: "Not printed", vis: "Viscosity", total: "GRAND TOTAL", goods: "Goods", shipping: "Shipping", cyl: (n) => `Cylinders (${n} colors)`, free: "Free", notes: "Notes", valid: (n) => `This offer is valid for ${n} days.`, sign: "Customer approval", ours: "Haifa Film", company: "Haifa Film for Plastic Industries Co.", slogan: "PROTECTION YOU CAN TRUST", line: "PRODUCTION · SALES · EXPORT", factory: "Factory: 10th of Ramadan City, Egypt – 6 Million area" },
  ar: { title: "عرض سعر", to: "مقدم إلى", no: "رقم العرض", date: "التاريخ", h: ["المواصفات", "المقاس", "الرولات", "الكمية", "سعر الوحدة", "الإجمالي"], mic: "ميكرون", sqm: "م²", kg: "كجم", printed: "مطبوع", plain: "بدون طباعة", vis: "اللزوجة", total: "الإجمالي الكلي", goods: "قيمة البضاعة", shipping: "تكلفة الشحن", cyl: (n) => `السلندرات - عدد الألوان: ${n}`, free: "مجانًا", notes: "ملاحظات", valid: (n) => `هذا العرض ساري لمدة ${n} يوم.`, sign: "موافقة العميل", ours: "حيفا", company: "حيفا لصناعة أفلام الحماية", slogan: "حماية تثق بها", line: "إنتاج · مبيعات · تصدير", factory: "المصنع: العاشر من رمضان، مصر – منطقة الـ 6 مليون" },
  zh: { title: "报价单", to: "客户", no: "报价单号", date: "日期", h: ["规格", "尺寸", "卷数", "数量", "单价", "金额"], mic: "微米", sqm: "平方米", kg: "公斤", printed: "有印刷", plain: "无印刷", vis: "粘度", total: "合计总额", goods: "货款", shipping: "运费", cyl: (n) => `版辊费 (${n}色)`, free: "免费", notes: "备注", valid: (n) => `本报价有效期 ${n} 天。`, sign: "客户确认", ours: "海发塑膜", company: "海发塑膜工业公司", slogan: "值得信赖的保护", line: "生产 · 销售 · 出口", factory: "工厂：埃及斋月十日城 600万区" },
};
const AR = { Clear: "شفاف", "Milky White": "أبيض حليبي", "B & W": "أبيض وأسود", Blue: "أزرق" };
const AR_VIS = { Low: "منخفضة", M: "متوسطة", H: "عالية", SH: "عالية جدًا", SSH: "فائقة" };
const AR_CUR = { EGP: "ج.م", USD: "دولار", CNY: "يوان", EUR: "يورو", GBP: "إسترليني", SAR: "ريال", AED: "درهم" };
const PER = 8;
const bytes = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error("asset"); return r.arrayBuffer(); });
const ARABIC = /[\u0600-\u06ff]/, CJK = /[\u3000-\u9fff\uff00-\uffef]/, LTR = /[A-Za-z0-9]/;
const hex = (c) => rgb(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
// words of a line in the order they are printed from left to right (in an Arabic line, Latin words keep their own order)
const visual = (words, rtl) => {
  if (!rtl) return words;
  const groups = [];
  words.forEach((w) => { const l = !ARABIC.test(w) && LTR.test(w); const g = groups.at(-1); if (l && g?.l) g.w.push(w); else groups.push({ l, w: [w] }); });
  return groups.reverse().flatMap((g) => g.w);
};

// cylinders are paid once per order, and are free from 300,000 m²
export const FREE_SQM = 300000;
export const charges = (d) => {
  const sqm = d.items.reduce((s, i) => s + (+itemSqm(i) || 0), 0);
  const colors = Math.max(0, Math.floor(+d.cylColors || 0));
  const cyl = sqm >= FREE_SQM ? 0 : colors * Math.max(0, +(d.cylPrice ?? 275) || 0);
  const ship = Math.max(0, +d.shipping || 0);
  return { sqm, colors, cyl, ship, total: totals(d).total + cyl + ship };
};

// real text (it can be selected and copied), laid out on a 1240 x 1754 grid = A4; Arabic is mirrored
export async function quoteFile(d) {
  const t = L[d.pdfLang] || L.en, rtl = d.pdfLang === "ar", W = 1240, H = 1754, k = 595.28 / W;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const embed = async (url) => doc.embedFont(await bytes(url), { subset: true });
  const [reg, strong] = [await embed(regular), await embed(bold)];
  const all = JSON.stringify([d, t]);
  const zh = CJK.test(all) ? await doc.embedFont(await bytes(cjk), { subset: false }) : null;   // pdf-lib loses Chinese glyphs when it subsets
  const img = await doc.embedPng(await bytes(logo)), adh = d.kind === "adhesive";
  for (let at = 0; at < d.items.length; at += PER) {
    const page = doc.addPage([595.28, 841.89]);
    let mirror = rtl;
    const cur = rtl ? AR_CUR[d.currency] || d.currency : d.currency;
    const box = (x, y, w, h, c, r = 0) => {
      const left = mirror ? W - x - w : x;
      page.drawSvgPath(`M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`, { x: left * k, y: (H - y) * k, scale: k, color: hex(c) });
    };
    const text = (s, x, y, size = 22, color = "#13233f", { bold: b, align = "start", max, ltr } = {}) => {
      const line = String(s ?? "");
      if (!line) return;
      const fontFor = (w) => (zh && CJK.test(w) ? zh : b ? strong : reg);
      const words = visual(line.split(" "), !ltr && ARABIC.test(line));
      const width = (sz) => words.reduce((sum, w) => sum + fontFor(w).widthOfTextAtSize(w, sz), 0) + (words.length - 1) * reg.widthOfTextAtSize(" ", sz);
      const sz = max ? Math.min(size, (size * max) / width(size)) : size;
      const total = width(sz), at = mirror ? W - x : x;
      let left = align === "center" ? at - total / 2 : (align === "start") !== mirror ? at : at - total;
      words.forEach((w, n) => {
        const font = fontFor(w), opts = { y: (H - y) * k, size: sz * k, color: hex(color) };
        if (w) page.drawText(w, { ...opts, x: left * k, font });
        left += font.widthOfTextAtSize(w, sz);
        if (n < words.length - 1) { page.drawText(" ", { ...opts, x: left * k, font: reg }); left += reg.widthOfTextAtSize(" ", sz); }
      });
    };
    box(0, 0, W, H, "#ffffff");
    box(0, 0, W, 215, "#082a5c"); box(0, 215, W, 8, "#f2b01e");
    box(60, 40, 136, 136, "#ffffff", 28); page.drawImage(img, { x: (mirror ? W - 188 : 68) * k, y: (H - 168) * k, width: 120 * k, height: 120 * k });
    text(t.company, 225, 92, 28, "#ffffff", { bold: true, max: 560 });
    text(t.slogan, 225, 134, 18, "#ffd86b", { bold: true });
    text(t.line, 225, 168, 16, "#9fc4ea");
    text(t.title, 1180, 135, 64, "#ffffff", { bold: true, align: "end" });
    box(80, 265, 660, 160, "#082a5c", 24);
    text(t.to, 115, 315, 20, "#9fc4ea");
    text(d.buyer, 115, 367, 38, "#ffffff", { bold: true, max: 590 });
    if (d.phone) text(d.phone, 115, 402, 20, "#ffd86b", { ltr: true });
    box(760, 265, 420, 160, "#eef6fd", 24);
    [[t.no, d.orderNo], [t.date, d.date]].forEach(([k, v], n) => { text(k, 790, 315 + n * 66, 18, "#5b6b86"); text(v, 1150, 320 + n * 66, 25, "#082a5c", { bold: true, align: "end", ltr: true }); });

    const xs = [105, 505, 690, 790, 930, 1155];
    box(80, 450, 1100, 62, "#0e4a86", 16);
    t.h.forEach((h, n) => text(h, xs[n], 490, 20, "#ffffff", { bold: true, align: n === 0 ? "start" : n === 5 ? "end" : "center" }));
    let y = 526;
    d.items.slice(at, at + PER).forEach((i, n) => {
      box(80, y, 1100, 92, n % 2 ? "#ffffff" : "#f5f8fc", 16);
      const color = rtl ? AR[i.color] || i.color : specText(i, "color", d.pdfLang);
      const print = logoBase(i.logo) === "Logo" ? `${t.printed} ${logoBrand(i.logo)}` : t.plain;
      text(`${color}${num(i.thickness) ? `  ·  ${i.thickness} ${t.mic}` : ""}`, xs[0], y + 40, 25, "#082a5c", { bold: true, max: 320 });
      text(`${print}${i.viscosity ? `  ·  ${t.vis}: ${rtl ? AR_VIS[i.viscosity] || i.viscosity : specText(i, "viscosity", d.pdfLang)}` : ""}`, xs[0], y + 73, 18, "#5b6b86", { max: 320 });
      const mid = (s, x, max) => text(s, x, y + 55, 22, "#13233f", { align: "center", max, ltr: !rtl });
      mid(`${plain(i.width || 0)} × ${plain(i.length || 0)} ${rtl ? "م" : "m"}`, xs[1], 170);
      mid(plain(i.qty || 0), xs[2], 80);
      text(`${plain(adh ? i.nw || 0 : itemSqm(i))} ${adh ? t.kg : t.sqm}`, xs[3], y + 55, 22, "#13233f", { align: "center", max: 120 });
      mid(`${num(i.price)} ${cur}`, xs[4], 130);
      text(`${money(itemTotal(i))}`, xs[5], y + 55, 25, "#082a5c", { bold: true, align: "end", max: 140, ltr: true });
      y += 100;
    });

    if (at + PER >= d.items.length) {
      y += 20;
      box(620, y, 560, 120, "#082a5c", 24);
      const c = charges(d);
      const area = `${money(c.sqm).replace(/\.00$/, "")} ${t.sqm}`;
      const rows = [[rtl ? `${t.goods} - ${area}` : `${t.goods} (${area})`, `${money(totals(d).total)} ${cur}`]];
      if (c.colors) rows.push([t.cyl(c.colors), c.cyl ? `${money(c.cyl)} ${cur}` : t.free]);
      if (c.ship) rows.push([t.shipping, `${money(c.ship)} ${cur}`]);
      const low = (rows.length - 1) * 28;
      box(620, y, 560, 120 + low, "#082a5c", 24);
      rows.forEach(([label, v], n) => {
        text(label, 655, y + 34 + n * 28, 19, "#9fc4ea", { max: 330 });
        text(v, 1145, y + 34 + n * 28, 20, "#ffffff", { align: "end", ltr: !rtl, max: 180 });
      });
      text(t.total, 655, y + 85 + low, 26, "#ffffff", { bold: true });
      text(`${money(c.total)} ${cur}`, 1145, y + 88 + low, 36, "#ffd86b", { bold: true, align: "end", ltr: !rtl, max: 340 });
      text(t.notes, 80, y + 30, 24, "#082a5c", { bold: true });
      [...String(d.notes || "").split("\n").filter(Boolean).slice(0, 3), num(d.valid) ? t.valid(d.valid) : ""].forEach((s, n) => text(s, 80, y + 68 + n * 34, 20, "#44546f", { max: 500 }));
      [[t.ours, 80], [t.sign, 760]].forEach(([k, x]) => { text(k, x, y + 230, 20, "#5b6b86"); box(x, y + 285, 400, 2, "#b8c4d6"); });
    }
    box(80, 1600, 1100, 118, "#eef6fd", 20);
    text(PHONES[1], 630, 1645, 28, "#082a5c", { bold: true, align: "center", ltr: true });
    text(EMAIL, 630, 1675, 19, "#0e4a86", { align: "center", ltr: true });
    text(t.factory, 630, 1705, 18, "#5b6b86", { align: "center", max: 1060 });
  }
  // "لا" is one glyph for two letters: text readers reverse Arabic glyph by glyph, so store its letters reversed to copy correctly
  [reg, strong].forEach((f) => f.embedder.glyphs.forEach((g) => { if (g?.codePoints.length > 1 && g.codePoints.every((c) => c >= 0x600 && c <= 0x6ff)) g.codePoints = [...g.codePoints].reverse(); }));
  // file name: our company - their company - today's date (without characters a file name cannot hold)
  const now = new Date(), today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  const name = [t.ours, d.buyer, today].map((v) => String(v).replace(/[\\/:*?"<>|]+/g, " ").trim()).filter(Boolean).join(" - ");
  return new File([await doc.save()], `${name}.pdf`, { type: "application/pdf" });
}
