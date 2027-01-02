import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import ScanPane from "./ScanPane";
import { useI18n } from "../lib/i18n";
import { joinScan } from "../lib/scan";
import { plain } from "../lib/utils";

// The "Check a month" look, shared by Import and Review old: numbered steps, then one full screen: list | delivery | PDF.
const TEXT = {
  ar: { left: "الباقي", all: "الكل", search: "رقم الطلب أو العميل أو الرولات…", none: "مفيش حاجة هنا.", page: "صفحة الـ PDF" },
  en: { left: "Left", all: "All", search: "Order no., customer or rolls…", none: "Nothing here.", page: "PDF page" },
  zh: { left: "待核对", all: "全部", search: "订单号、客户或卷数…", none: "没有内容。", page: "PDF 页码" },
};
export const n2 = (x) => plain(Math.round((x + 1e-9) * 100) / 100);
export const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
export const bigButton = "flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-40";

export const Step = ({ title, children }) => <section className={card}><h3 className="mb-3 text-sm font-bold">{title}</h3>{children}</section>;
export const Stats = ({ items }) => items.map(([v, label]) => <p key={label}><b className="block text-2xl font-extrabold tabular-nums">{n2(v)}</b><span className="text-xs text-slate-500">{label}</span></p>);
export const Progress = ({ done, total }) => <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200"><span className="block h-full bg-emerald-500 transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></span>;

export function PageBar({ file, page, scans, onLink, note }) {
  const { lang, t } = useI18n(), T = TEXT[lang] || TEXT.en;
  const pages = scans.find((s) => s.path === file)?.pages || 0, at = Number(page) || 1;
  const step = "rounded-lg border border-slate-200 bg-white p-2 disabled:opacity-30";
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-2 text-sm">
      {scans.length > 1 && <select value={file} onChange={(e) => onLink({ file: e.target.value, page: "" })} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"><option value="">{t("scanPickPdf")}</option>{scans.map((s) => <option key={s.path} value={s.path}>{s.name}</option>)}</select>}
      {file && <>
        <button type="button" className={step} disabled={at <= 1} onClick={() => onLink({ page: at - 1 })} title={t("rvPrev")}><ChevronLeft size={18} /></button>
        <label className="flex items-center gap-2 font-semibold">{T.page}<input type="number" min="1" value={page} onChange={(e) => onLink({ page: e.target.value })} className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center font-bold" />{pages > 0 && <span className="text-slate-400">/ {pages}</span>}</label>
        <button type="button" className={step} disabled={pages > 0 && at >= pages} onClick={() => onLink({ page: at + 1 })} title={t("rvNext")}><ChevronRight size={18} /></button>
      </>}
      {note && <span className="ms-auto max-w-sm truncate text-xs text-amber-700" title={note}>{note}</span>}
    </div>
  );
}

// items: [{ id, done, title, sub, find, tag }]
export default function CheckScreen({ title, items, activeId, onSelect, onClose, onEnter, paused, headerExtra, buttons, pageBar, scan, children }) {
  const { lang, t } = useI18n(), T = TEXT[lang] || TEXT.en;
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("left");
  const done = items.filter((x) => x.done).length;
  const needle = q.trim().toLowerCase();
  const shown = items.filter((x) => (needle ? x.find.toLowerCase().includes(needle) : tab === "all" || !x.done || x.id === activeId));
  const at = shown.findIndex((x) => x.id === activeId);
  const go = (k) => { const x = shown[at + k]; if (x) onSelect(x.id); };
  const active = useRef(null);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [activeId]);
  // Escape closes this screen only (never the window behind), Enter = correct, arrows = previous / next
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (paused || /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
      if (e.key === "Enter" && onEnter) { e.preventDefault(); onEnter(); }
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  const arrow = "rounded-xl border border-slate-200 p-3 disabled:opacity-30";
  return createPortal(
    <div className="fixed inset-0 z-[55] flex flex-col bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <b className="text-lg">{title}</b>
          <span className="text-sm font-bold text-emerald-700">✓ {done} / {items.length}</span>
          <span className="ms-auto flex items-center gap-2">{headerExtra}<button type="button" onClick={onClose} title={t("cancel")} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={22} /></button></span>
        </div>
        <Progress done={done} total={items.length} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
        <nav className="flex max-h-60 shrink-0 flex-col border-b border-slate-200 bg-white lg:max-h-none lg:w-60 lg:border-b-0 lg:border-e">
          <div className="space-y-2 p-2">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2"><Search size={14} className="text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.search} className="w-full bg-transparent py-2 text-xs outline-none" /></label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              {["left", "all"].map((k) => <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-md py-1.5 ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{T[k]} ({k === "all" ? items.length : items.length - done})</button>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {shown.map((x) => (
              <button key={x.id} ref={x.id === activeId ? active : null} type="button" onClick={() => onSelect(x.id)} className={`flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-start ${x.id === activeId ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${x.done ? "bg-emerald-500 text-white" : "border-2 border-slate-300"}`}>{x.done && <Check size={12} />}</span>
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{x.title}</b><span className="block truncate text-xs text-slate-500">{x.sub}</span>{x.tag}</span>
              </button>
            ))}
            {!shown.length && <p className="p-4 text-center text-xs text-slate-400">{T.none}</p>}
          </div>
        </nav>
        <section className="flex shrink-0 flex-col border-slate-200 lg:w-[28rem] lg:border-e xl:w-[34rem]">
          <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">{children}</div>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white p-3">
            <button type="button" className={arrow} disabled={at <= 0} onClick={() => go(-1)} title={t("rvPrev")}><ChevronLeft size={20} /></button>
            {buttons}
            <button type="button" className={`${arrow} ms-auto`} disabled={at < 0 || at >= shown.length - 1} onClick={() => go(1)} title={t("rvNext")}><ChevronRight size={20} /></button>
          </div>
        </section>
        <div className="flex h-[80vh] shrink-0 flex-col bg-white lg:h-auto lg:min-w-0 lg:flex-1">
          {pageBar}
          <div className="min-h-0 flex-1">{scan ? <ScanPane bare path={scan} /> : <p className="p-10 text-center text-sm text-slate-500">{t("scanPickHint")}</p>}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
