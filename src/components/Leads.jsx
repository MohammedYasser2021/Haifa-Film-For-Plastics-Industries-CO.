import React, { useEffect, useState } from "react";
import { MessageCircle, FileText, UserPlus, Trash2, Check, FileSpreadsheet } from "lucide-react";
import CountryPicker, { Flag, countryName, dialOf } from "./CountryPicker";
import ExcelJS from "exceljs";
import { field, input, card } from "../lib/quote";
import { useFeedback } from "./Feedback";
import { supabase } from "../lib/supabase";
import { saveCustomer } from "../lib/api";
import { waNumber } from "../lib/catalog";
import { hasCJK } from "../lib/customers";

const T = {
  ar: { country: "الدولة", excel: "تصدير إكسل", name: "الشركة / الشخص", phone: "التليفون", note: "ملاحظة (عايزين إيه)", next: "المتابعة يوم", add: "حفظ العميل المحتمل", search: "ابحث بالاسم أو التليفون", all: "الكل", st: ["تم التواصل", "رد", "مهتم", "اتبعت عرض السعر", "عميل"], convert: "إضافة للعملاء", quote: "عرض سعر", done: "اتضاف للعملاء", fail: "تعذر الحفظ. اتأكد إن supabase-leads.sql اتشغل.", empty: "لسه مفيش عملاء محتملين. ضيف أول شخص كلمته.", del: "تحذف العميل المحتمل ده؟", due: "مستحق", today: "تواصل النهارده", last: "آخر تواصل", dup: "الرقم ده محفوظ قبل كده باسم", anyway: "تحفظه تاني؟", msg: "رسالة", m: ["تعريف", "الكتالوج", "متابعة"], quotes: "عروض الأسعار المبعوتة" },
  en: { country: "Country", excel: "Export Excel", name: "Company / person", phone: "Phone", note: "Note (what they want)", next: "Follow up on", add: "Save lead", search: "Search name or phone", all: "All", st: ["Contacted", "Replied", "Interested", "Quote sent", "Customer"], convert: "Add to customers", quote: "Quote", done: "Added to customers", fail: "Could not save. Check that supabase-leads.sql was run.", empty: "No leads yet. Add the first person you spoke to.", del: "Delete this lead?", due: "Due", today: "Contact today", last: "Last contact", dup: "This number is already saved under", anyway: "Save it again?", msg: "Message", m: ["Introduction", "Catalogue", "Follow-up"], quotes: "Quotations sent" },
  zh: { country: "国家", excel: "导出 Excel", name: "公司 / 联系人", phone: "电话", note: "备注（需求）", next: "跟进日期", add: "保存", search: "搜索名称或电话", all: "全部", st: ["已联系", "已回复", "有意向", "已报价", "成交客户"], convert: "加入客户", quote: "报价", done: "已加入客户", fail: "保存失败，请确认已运行 supabase-leads.sql。", empty: "还没有记录。", del: "删除该记录？", due: "到期", today: "今天要联系", last: "上次联系", dup: "该号码已登记在", anyway: "仍要保存吗？", msg: "消息", m: ["自我介绍", "发送目录", "跟进"], quotes: "已发报价" },
};
// ready WhatsApp messages: introduction, catalogue, follow-up after a quotation
const MSG = {
  ar: [(n) => `مرحبًا ${n}، معك شركة حيفا لصناعة أفلام الحماية. ننتج أفلام الحماية والشرائط اللاصقة ومواد التغليف بالمقاسات المطلوبة. يسعدنا التعاون معكم.`, (n) => `مرحبًا ${n}، نرسل لكم كتالوج منتجات حيفا. أخبرونا بالمقاسات والكميات المطلوبة.`, (n) => `مرحبًا ${n}، نتابع معكم بخصوص عرض السعر. هل لديكم أي استفسار؟`],
  en: [(n) => `Hello ${n}, this is Haifa Film. We make protective films, tapes and packaging to size. We would be glad to work with you.`, (n) => `Hello ${n}, here is the Haifa Film product catalogue. Tell us the sizes and quantities you need.`, (n) => `Hello ${n}, I am following up on our quotation. Do you have any questions?`],
  zh: [(n) => `${n} 您好，我们是海发塑膜，可按尺寸定制保护膜、胶带和包装材料，期待与您合作。`, (n) => `${n} 您好，这是海发塑膜的产品目录，请告诉我们所需尺寸和数量。`, (n) => `${n} 您好，想跟进一下我们的报价，请问还有什么问题吗？`],
};
const msgLang = (c) => (["CN", "TW", "HK"].includes(c) ? "zh" : !c || ["EG", "SA", "AE", "KW", "QA", "BH", "OM", "JO", "LB", "SY", "IQ", "YE", "LY", "SD", "PS", "DZ", "MA", "TN"].includes(c) ? "ar" : "en");
const STATUS = ["contacted", "replied", "interested", "quoted", "customer"];
const btn = "flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold";
const blank = { country: "EG", name: "", phone: "", note: "", next_date: "" };

export default function Leads({ lang, onQuote }) {
  const x = T[lang] || T.en;
  const { success, error } = useFeedback();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(blank);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const load = async () => {
    const { data, error: e } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
    if (e) error(x.fail); else setRows(data);
  };
  useEffect(() => { load(); }, []);
  const run = async (job) => { const { error: e } = await job; if (e) { error(x.fail); return false; } await load(); return true; };
  const add = async () => {
    const p = f.phone.trim(), phone = !p || p.startsWith("+") ? p : `+${dialOf(f.country)} ${p.replace(/^0+/, "")}`;
    const same = waNumber(phone) && rows.find((r) => waNumber(r.phone) === waNumber(phone));
    if (same && !window.confirm(`${x.dup}: ${same.name}. ${x.anyway}`)) return;
    if (await run(supabase.from("leads").insert({ ...f, phone, next_date: f.next_date || null }))) setF(blank);
  };
  const patch = (id, v) => run(supabase.from("leads").update(v).eq("id", id));
  const convert = async (r) => {
    try { await saveCustomer({ nameEn: r.name, nameZh: hasCJK(r.name) ? r.name : "", code: "" }); }
    catch (e) { if (e.message !== "EXISTS") return error(x.fail); }
    if (await patch(r.id, { status: "customer" })) success(x.done);
  };
  const excel = async () => {
    const EN = T.en.st;
    const wb = new ExcelJS.Workbook();
    const sum = wb.addWorksheet("Summary");
    sum.addRows([["Status", "Count"], ...STATUS.map((s, i) => [EN[i], rows.filter((r) => r.status === s).length]), ["Total", rows.length]]);
    sum.columns.forEach((c) => { c.width = 24; });
    const ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [["Customer", 30], ["Phone", 20], ["Status", 20], ["Notes", 45], ["Follow up", 16], ["Added", 16], ["Country", 22]].map(([header, width]) => ({ header, width }));
    rows.forEach((r) => ws.addRow([r.name, r.phone, EN[STATUS.indexOf(r.status)], r.note, r.next_date || "", r.created_at.slice(0, 10), countryName(r.country)]));
    ws.autoFilter = "A1:G1";
    [sum, ws].forEach((w) => w.eachRow((row, n) => row.eachCell((c) => {
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      c.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
      if (n === 1) { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF082A5C" } }; }
    })));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()]));
    a.download = `Haifa-Leads-${new Date().toLocaleDateString("en-CA")}.xlsx`; a.click();
  };
  const today = new Date().toLocaleDateString("en-CA");
  const dueList = rows.filter((r) => r.next_date && r.next_date <= today && r.status !== "customer").sort((a, b) => a.next_date.localeCompare(b.next_date));
  // opening WhatsApp counts as a contact
  const wa = (r, n) => {
    window.open(`https://wa.me/${waNumber(r.phone)}${n === undefined ? "" : `?text=${encodeURIComponent(MSG[msgLang(r.country)][n](r.name))}`}`, "_blank", "noreferrer");
    patch(r.id, { last_contact: today });
  };
  const shown = rows.filter((r) => (!filter || r.status === filter) && `${r.name} ${r.phone}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      {dueList.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <h3 className="font-bold text-amber-900">{x.today} ({dueList.length})</h3>
          {dueList.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm text-slate-900">
              <b>{r.name}</b><span className="text-xs text-slate-500">{r.next_date}</span>
              {waNumber(r.phone) && <button className={`${btn} ms-auto bg-white text-emerald-700`} onClick={() => wa(r, 2)}><MessageCircle size={14} />WhatsApp</button>}
            </div>
          ))}
        </section>
      )}
      <section className={`${card} grid gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
        <div className={field}>{x.country}<CountryPicker lang={lang} value={f.country} onChange={(country) => setF({ ...f, country })} /></div>
        {[["name", "name"], ["phone", "phone"], ["note", "note"], ["next_date", "next"]].map(([k, l]) => (
          <label key={k} className={field}>{x[l]}<span className="flex items-center gap-2" dir={k === "phone" ? "ltr" : undefined}>{k === "phone" && <span className="shrink-0 font-normal text-slate-500">+{dialOf(f.country)}</span>}<input className={input} type={k === "next_date" ? "date" : "text"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></span></label>
        ))}
        <button disabled={!f.name.trim()} onClick={add} className="h-11 self-end rounded-xl bg-sky-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{x.add}</button>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        {["", ...STATUS].map((s, i) => <button key={s} onClick={() => setFilter(s)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === s ? "bg-sky-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{i ? x.st[i - 1] : x.all} ({rows.filter((r) => !s || r.status === s).length})</button>)}
        <input className={`${input} sm:ms-auto sm:w-60`} placeholder={x.search} value={q} onChange={(e) => setQ(e.target.value)} />
        <button disabled={!rows.length} onClick={excel} className="flex h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-40"><FileSpreadsheet size={17} />{x.excel}</button>
      </div>
      {!rows.length && <p className="p-6 text-center text-sm text-slate-500">{x.empty}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((r) => (
          <article key={r.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-bold text-slate-900">{r.name}</p><p className="text-sm text-slate-500" dir="ltr">{r.phone}</p>{r.country && <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><Flag code={r.country} />{countryName(r.country, lang)}</p>}</div>
              <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs" value={r.status} onChange={(e) => patch(r.id, { status: e.target.value })}>{STATUS.map((s, i) => <option key={s} value={s}>{x.st[i]}</option>)}</select>
            </div>
            <input className={input} defaultValue={r.note} placeholder={x.note} onBlur={(e) => e.target.value !== r.note && patch(r.id, { note: e.target.value })} />
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs" value={r.next_date || ""} onChange={(e) => patch(r.id, { next_date: e.target.value || null })} />
              {r.next_date && r.next_date <= today && r.status !== "customer" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{x.due}</span>}
              {waNumber(r.phone) && <button className={`${btn} text-emerald-700`} onClick={() => wa(r)}><MessageCircle size={14} />WhatsApp</button>}
              {waNumber(r.phone) && <select className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs" value="" onChange={(e) => wa(r, Number(e.target.value))}><option value="" disabled>{x.msg}</option>{x.m.map((m, n) => <option key={m} value={n}>{m}</option>)}</select>}
              <button className={btn} onClick={() => onQuote(r)}><FileText size={14} />{x.quote}</button>
              {r.status === "customer" ? <Check size={16} className="text-emerald-600" /> : <button className={btn} onClick={() => convert(r)}><UserPlus size={14} />{x.convert}</button>}
              <button className="ms-auto text-rose-500" onClick={() => window.confirm(x.del) && run(supabase.from("leads").delete().eq("id", r.id))}><Trash2 size={15} /></button>
            </div>
            {r.quote_nos?.length > 0 && <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-700"><FileText size={14} />{x.quotes}: {r.quote_nos.length}</p>}
            {r.last_contact && <p className="text-xs text-slate-500">{x.last}: {r.last_contact}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}
