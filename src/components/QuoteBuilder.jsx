import React, { useEffect, useState } from "react";
import { Plus, Trash2, Download, Share2, MessageCircle, HelpCircle, Eye } from "lucide-react";
import { AR_OPT } from "../lib/arTerms";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import ColorInput from "./ColorInput";
import { supabase } from "../lib/supabase";
import { quoteFile, charges, FREE_SQM } from "../lib/quoteDraw";
import { waNumber } from "../lib/catalog";
import { field, input, card } from "../lib/quote";
import { CURRENCIES, VISCOSITY_OPTIONS, emptyDelivery, emptyItem, logoBase, logoBrand, makeLogo, totals, money, specText } from "../lib/utils";

const T = {
  ar: { preview: "معاينة", valid: "صالح لمدة (أيام)", lead: "عميل من العملاء المحتملين", none: "— اكتب الاسم —", buyer: "العميل", phone: "واتساب العميل", no: "رقم عرض السعر", date: "التاريخ", kind: "النوع", regular: "عادي (بالمتر المربع)", adh: "فيلم لاصق (بالكيلو)", currency: "العملة", pdfLang: "لغة الـ PDF", color: "اللون", logo: "الطباعة", printed: "مطبوع", plain: "من غير طباعة", brand: "الاسم المطبوع", viscosity: "اللزوجة", thickness: "السمك (ميكرون)", width: "العرض (م)", length: "م / رول", qty: "الرولات", gw: "قائم كجم", nw: "صافي كجم", price: "سعر الوحدة", ship: "تكلفة الشحن", goods: "البضاعة", shipping: "الشحن", cylColors: "ألوان السلندرات", cylPrice: "سعر اللون", cyl: "السلندرات", free: "مجاناً (300,000 م² أو أكتر)", area: "إجمالي م²", add: "إضافة سطر", notes: "ملاحظات (بتظهر في الـ PDF)", total: "الإجمالي", ask: "اسأل سهام عن السعر", send: "إرسال لواتساب العميل", share: "مشاركة الـ PDF", download: "تحميل PDF", attach: "الـ PDF اتحمل. ارفقه في الشات اللي اتفتح.", need: "عشان تعمل الـ PDF املا العميل والمقاسات والكميات والأسعار.", saved: "المسودة محفوظة على الجهاز ده لحد ما السعر يوصل.", reset: "عرض سعر جديد", fail: "تعذر إنشاء الـ PDF", notSaved: "عرض السعر متسجلش. شغّل supabase-leads.sql تاني." },
  en: { preview: "Preview", valid: "Valid (days)", lead: "Customer from My leads", none: "— type the name —", buyer: "Buyer", phone: "Customer WhatsApp", no: "Quotation No.", date: "Date", kind: "Type", regular: "Regular (per sqm)", adh: "Adhesive Film (per kg)", currency: "Currency", pdfLang: "PDF language", color: "Color", logo: "Printing", printed: "Printed", plain: "Not printed", brand: "Printed name", viscosity: "Viscosity", thickness: "Thickness (mic)", width: "Width (m)", length: "M / Roll", qty: "Rolls", gw: "Gross kg", nw: "Net kg", price: "Unit price", ship: "Shipping cost", goods: "Goods", shipping: "Shipping", cylColors: "Cylinder colors", cylPrice: "Price per color", cyl: "Cylinders", free: "Free (300,000 m² or more)", area: "Total m²", add: "Add row", notes: "Notes (shown on the PDF)", total: "Total", ask: "Ask Seham for the price", send: "Send to customer's WhatsApp", share: "Share PDF", download: "Download PDF", attach: "The PDF was downloaded. Attach it in the chat that opened.", need: "To create the PDF fill in the buyer, sizes, quantities and prices.", saved: "The draft is saved on this device while you wait for the price.", reset: "New quotation", fail: "Could not create the PDF", notSaved: "The quotation was not counted. Run supabase-leads.sql again." },
  zh: { preview: "预览", valid: "有效期（天）", lead: "从意向客户选择", none: "— 手动输入 —", buyer: "买家", phone: "客户 WhatsApp", no: "报价单号", date: "日期", kind: "类型", regular: "普通（按平方米）", adh: "胶膜（按公斤）", currency: "币种", pdfLang: "PDF 语言", color: "颜色", logo: "印刷", printed: "有印刷", plain: "无印刷", brand: "印刷内容", viscosity: "粘度", thickness: "厚度 (微米)", width: "宽度 (米)", length: "米/卷", qty: "卷数", gw: "毛重 kg", nw: "净重 kg", price: "单价", ship: "运费", goods: "货款", shipping: "运费", cylColors: "版辊颜色数", cylPrice: "每色价格", cyl: "版辊费", free: "免费（300,000 平方米以上）", area: "总平方米", add: "添加一行", notes: "备注（显示在 PDF 上）", total: "总计", ask: "向 Seham 询价", send: "发送到客户 WhatsApp", share: "分享 PDF", download: "下载 PDF", attach: "PDF 已下载，请在打开的聊天中添加附件。", need: "请填写买家、尺寸、数量和单价。", saved: "等待价格时，草稿保存在本设备。", reset: "新报价单", fail: "PDF 生成失败", notSaved: "报价次数未记录，请重新运行 supabase-leads.sql。" },
};
const KEY = "quote_draft";
const fresh = () => ({ ...emptyDelivery(), orderNo: `Q-${Date.now().toString().slice(-6)}`, phone: "", leadId: "", pdfLang: "en", valid: "7", shipping: "", cylColors: "", cylPrice: "275" });
const stored = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const fromLead = (d, r) => ({ ...d, leadId: r?.id || "", buyer: r?.name || "", phone: r?.phone || "" });
const btn = "flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-40";

export default function QuoteBuilder({ start }) {
  const { lang } = useI18n();
  const x = T[lang] || T.en;
  const { success, error } = useFeedback();
  const [d, setD] = useState(() => { const s = stored(); return start && s?.leadId !== start.id ? fromLead(fresh(), start) : s || fresh(); });
  const [leads, setLeads] = useState([]);
  useEffect(() => { supabase.from("leads").select("id,name,phone").order("name").then(({ data }) => setLeads(data || [])); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } }, [d]);

  const adh = d.kind === "adhesive";
  const up = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const upItem = (id, k, v) => setD((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, [k]: v } : i)) }));
  const setKind = (kind) => setD((p) => ({ ...p, kind, items: p.items.map((i) => ({ ...i, adh: kind === "adhesive" })) }));
  const filled = d.items.every((i) => +i.width > 0 && +i.length > 0 && +i.qty > 0 && (!adh || +i.nw > 0));
  const ready = d.buyer.trim() && d.date && filled && d.items.every((i) => +i.price > 0);
  const c = charges(d);
  const nums = ["thickness", "width", "length", "qty", ...(adh ? ["gw", "nw"] : []), "price"];

  const text = (k, props) => <label className={field}>{x[k === "orderNo" ? "no" : k]}<input className={input} value={d[k]} onChange={(e) => up(k, e.target.value)} {...props} /></label>;
  const pick = (label, value, options, onChange) => <label className={field}>{label}<select className={input} value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;

  const askPrice = () => {
    const lines = d.items.map((i, n) => `${n + 1}) Thickness: ${i.thickness || "?"} mic | Size: ${i.width || "?"} m x ${i.length || "?"} m | Rolls: ${i.qty || "?"}${adh ? ` | Net weight: ${i.nw || "?"} kg` : ""} | Color: ${i.color} | ${logoBase(i.logo) === "Logo" ? `Printed ${logoBrand(i.logo)}` : "Not printed"} | Viscosity: ${i.viscosity || "-"}`);
    window.open(`https://wa.me/?text=${encodeURIComponent([`Hello Seham, I need the price per ${adh ? "kg" : "sqm"} for ${d.buyer}:`, ...lines].join("\n"))}`, "_blank");
  };
  const show = async () => {
    const tab = window.open("", "_blank");
    try { tab.location = URL.createObjectURL(await quoteFile(d)); } catch { tab?.close(); error(x.fail); }
  };
  const save = (f) => { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const quoted = () => d.leadId && supabase.from("leads").update({ status: "quoted" }).eq("id", d.leadId).neq("status", "customer").then(() => {});
  // only the quotation numbers are kept (to count them); the same number is counted once
  const record = async () => {
    const id = d.leadId || leads.find((r) => r.name.trim().toLowerCase() === d.buyer.trim().toLowerCase())?.id;
    if (!id) return;
    const { data, error: e } = await supabase.from("leads").select("quote_nos").eq("id", id).single();
    if (e) return error(x.notSaved);
    if (data.quote_nos.includes(d.orderNo)) return;
    const { error: u } = await supabase.from("leads").update({ quote_nos: [...data.quote_nos, d.orderNo] }).eq("id", id);
    if (u) error(x.notSaved);
  };
  const run = async (mode) => {
    const chat = mode === "chat" ? window.open("", "_blank") : null;   // opened now so the browser does not block it
    try {
      const f = await quoteFile(d);
      if (mode === "share" && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
      else save(f);
      await record();
      if (chat) { chat.location = `https://wa.me/${waNumber(d.phone)}?text=${encodeURIComponent(({ ar: `مرحبًا ${d.buyer}، هذا عرض السعر رقم ${d.orderNo} من حيفا.`, zh: `${d.buyer} 您好，这是海发塑膜的报价单 ${d.orderNo}。` })[d.pdfLang] || `Hello ${d.buyer}, this is quotation ${d.orderNo} from Haifa Film.`)}`; success(x.attach); quoted(); }
    } catch (e) { chat?.close(); if (e.name !== "AbortError") error(x.fail); }
  };

  return (
    <div className="space-y-4">
      <section className={`${card} grid gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        {pick(x.lead, d.leadId, [["", x.none], ...leads.map((r) => [r.id, r.name])], (id) => setD((p) => fromLead(p, leads.find((r) => r.id === id))))}
        {text("buyer")}{text("phone", { dir: "ltr", inputMode: "tel" })}{text("orderNo")}{text("date", { type: "date" })}
        {pick(x.kind, d.kind, [["regular", x.regular], ["adhesive", x.adh]], setKind)}
        {pick(x.currency, d.currency, CURRENCIES.map((c) => [c, c]), (v) => up("currency", v))}
        {pick(x.pdfLang, d.pdfLang, [["en", "English"], ["ar", "Arabic"], ["zh", "中文"]], (v) => up("pdfLang", v))}
      </section>

      {d.items.map((i, n) => (
        <section key={i.id} className={card}>
          <div className="mb-3 flex items-center justify-between"><p className="font-bold text-slate-900">#{n + 1}</p>
            {d.items.length > 1 && <button onClick={() => up("items", d.items.filter((r) => r.id !== i.id))} className="text-rose-500"><Trash2 size={17} /></button>}
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className={field}>{x.color}<ColorInput label={x.color} className={input} value={i.color} onChange={(v) => upItem(i.id, "color", v)} render={(c) => (lang === "ar" ? AR_OPT[c] || c : specText({ color: c }, "color", lang))} /></div>
            {pick(x.logo, logoBase(i.logo), [["No Logo", x.plain], ["Logo", x.printed]], (v) => upItem(i.id, "logo", makeLogo(v, logoBrand(i.logo))))}
            {logoBase(i.logo) === "Logo" && <label className={field}>{x.brand}<input className={input} value={logoBrand(i.logo)} onChange={(e) => upItem(i.id, "logo", makeLogo("Logo", e.target.value))} /></label>}
            {pick(x.viscosity, i.viscosity, VISCOSITY_OPTIONS.map((v) => [v, v ? (lang === "ar" ? AR_OPT[v] || v : specText({ viscosity: v }, "viscosity", lang)) : "—"]), (v) => upItem(i.id, "viscosity", v))}
            {nums.map((k) => <label key={k} className={field}>{x[k]}<input className={input} type="number" min="0" step="any" value={i[k] ?? ""} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => upItem(i.id, k, e.target.value)} /></label>)}
          </div>
        </section>
      ))}
      <button onClick={() => up("items", [...d.items, { ...d.items.at(-1), id: emptyItem().id, width: "", length: "", qty: "", gw: "", nw: "" }])} className={`${btn} w-full border-2 border-dashed border-sky-300 text-sky-700`}><Plus size={17} />{x.add}</button>

      <section className={`${card} space-y-4`}>
        <div className="grid items-end gap-4 sm:grid-cols-4"><div className="sm:col-span-2">{text("notes")}</div>{text("valid", { type: "number" })}<label className={field}>{x.ship}<input className={input} type="number" min="0" step="any" value={d.shipping ?? ""} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => up("shipping", e.target.value)} /></label></div>
        <div className="grid items-end gap-4 sm:grid-cols-4">
          {["cylColors", "cylPrice"].map((k) => <label key={k} className={field}>{x[k]}<input className={input} type="number" min="0" step={k === "cylColors" ? "1" : "any"} value={d[k] ?? (k === "cylPrice" ? "275" : "")} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => up(k, e.target.value)} /></label>)}
        </div>
        <p className="text-sm text-slate-600">{x.area}: {money(c.sqm)} · {x.goods}: {money(totals(d).total)} {d.currency}{c.colors > 0 && ` · ${x.cyl}: ${c.sqm >= FREE_SQM ? x.free : `${money(c.cyl)} ${d.currency}`}`}{c.ship > 0 && ` · ${x.shipping}: ${money(c.ship)} ${d.currency}`}</p>
        <p className="text-2xl font-extrabold text-slate-900">{x.total}: {money(c.total)} {d.currency}</p>
        <p className="text-sm text-slate-500">{ready ? x.saved : `${x.need} ${x.saved}`}</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={!d.buyer.trim()} onClick={askPrice} className={`${btn} bg-amber-400 text-slate-900`}><HelpCircle size={17} />{x.ask}</button>
          <button disabled={!ready || !waNumber(d.phone)} onClick={() => run("chat")} className={`${btn} bg-emerald-600 text-white`}><MessageCircle size={17} />{x.send}</button>
          <button disabled={!ready} onClick={show} className={`${btn} border border-slate-300`}><Eye size={17} />{x.preview}</button>
          <button disabled={!ready} onClick={() => run("share")} className={`${btn} border border-slate-300`}><Share2 size={17} />{x.share}</button>
          <button disabled={!ready} onClick={() => run("download")} className={`${btn} bg-sky-700 text-white`}><Download size={17} />{x.download}</button>
          <button onClick={() => setD(fresh())} className={`${btn} ms-auto text-slate-500`}>{x.reset}</button>
        </div>
      </section>
    </div>
  );
}
