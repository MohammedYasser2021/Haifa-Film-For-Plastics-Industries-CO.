import React, { useState } from "react";
import { Download, Share2, Eye, MapPin, FileText } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import Leads from "./Leads";
import QuoteBuilder from "./QuoteBuilder";
import { PHONES, EMAIL, card } from "../lib/quote";
import { CATALOGS, buildCatalog } from "../lib/catalog";

const TEXT = {
  ar: { tabs: { leads: "العملاء المحتملين", quote: "عرض سعر", catalogue: "الكتالوج" }, hero: "أفلام حماية وشرائط لاصقة وتغليف، بالمقاس المطلوب", egypt: "مصنعنا في مصر · العاشر من رمضان، منطقة الـ 6 مليون", catalogues: "كتالوج المنتجات", sub: "18 صفحة · كل المنتجات والمواصفات", open: "فتح", download: "تحميل", share: "مشاركة", done: "الكتالوج جاهز", fail: "تعذر تجهيز الكتالوج. جرب تاني.", noShare: "المتصفح ده مش بيدعم مشاركة الملفات، فالكتالوج اتحمل. ارفقه في الواتساب." },
  en: { tabs: { leads: "My leads", quote: "Quotation", catalogue: "Catalogue" }, hero: "Protective films, tapes and packaging, made to size", egypt: "Our factory in Egypt · 10th of Ramadan, 6 Million area", catalogues: "Product catalogue", sub: "18 pages · all products and specifications", open: "Open", download: "Download", share: "Share", done: "Catalogue ready", fail: "The catalogue could not be prepared. Try again.", noShare: "This browser cannot share files, so the catalogue was downloaded. Attach it in WhatsApp." },
  zh: { tabs: { leads: "意向客户", quote: "报价单", catalogue: "产品目录" }, hero: "保护膜、胶带与包装材料，按需定制", egypt: "埃及工厂 · 斋月十日城 600万区", catalogues: "产品目录", sub: "18 页 · 全部产品与参数", open: "打开", download: "下载", share: "分享", done: "目录已生成", fail: "目录生成失败，请重试。", noShare: "此浏览器无法分享文件，已改为下载，请在 WhatsApp 中添加附件。" },
};
const btn = "flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold disabled:opacity-50";

export default function MarketingPage() {
  const { lang } = useI18n();
  const { success, error } = useFeedback();
  const x = TEXT[lang] || TEXT.en;
  const [tab, setTab] = useState("leads");
  const [quoteFor, setQuoteFor] = useState(null);
  const [busy, setBusy] = useState("");

  // the PDF is fetched only when a button is pressed, so the page stays light
  const run = async (l, share) => {
    setBusy(l);
    try {
      const file = await buildCatalog(l);
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        success(share ? x.noShare : x.done);
      }
    } catch (e) { if (e.name !== "AbortError") error(x.fail); }
    setBusy("");
  };

  return (
    <div className="space-y-4">
      <section className="brand-bg rounded-2xl p-5 text-white sm:p-7">
        <p className="gold-grad text-sm font-bold">Haifa Film · 海发塑膜</p>
        <h2 className="mt-1 text-xl font-extrabold sm:text-2xl">{x.hero}</h2>
        <p className="mt-2 text-sm font-semibold" dir="ltr">{PHONES.join("  |  ")} · {EMAIL}</p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-300/60 px-3 py-1.5 text-sm"><MapPin size={16} />{x.egypt}</p>
      </section>

      <nav className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
        {["leads", "quote", "catalogue"].map((k) => <button key={k} onClick={() => setTab(k)} className={`rounded-xl px-2 py-2.5 text-sm font-bold ${tab === k ? "bg-white text-sky-800 shadow-sm" : "text-slate-500"}`}>{x.tabs[k]}</button>)}
      </nav>
      {tab === "leads" && <Leads lang={lang} onQuote={(r) => { setQuoteFor(r); setTab("quote"); }} />}
      {tab === "quote" && <QuoteBuilder key={quoteFor?.id || "new"} start={quoteFor} />}
      {tab === "catalogue" && (
        <section className={card}>
          <h2 className="text-lg font-bold text-slate-900">{x.catalogues}</h2>
          <p className="mb-4 text-sm text-slate-500">{x.sub}</p>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(CATALOGS).map(([l, c]) => (
              <div key={l} className="space-y-4 rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center gap-3">
                  <span className="brand-bg flex h-12 w-12 items-center justify-center rounded-xl text-amber-300"><FileText size={22} /></span>
                  <div><p className="font-bold text-slate-900">{c.label}</p><p className="text-xs text-slate-500">PDF</p></div>
                </div>
                <button disabled={!!busy} onClick={() => run(l, true)} className={`${btn} w-full bg-emerald-600 text-white`}><Share2 size={17} />{busy === l ? "…" : x.share}</button>
                <div className="grid grid-cols-2 gap-2">
                  <a href={c.url} target="_blank" rel="noreferrer" className={`${btn} border border-slate-200 text-slate-700`}><Eye size={16} />{x.open}</a>
                  <button disabled={!!busy} onClick={() => run(l, false)} className={`${btn} border border-slate-200 text-slate-700`}><Download size={16} />{x.download}</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
