import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, Pencil, Search, X, FileCheck2 } from "lucide-react";
import ScanUpload from "./ScanUpload";
import ScanPane from "./ScanPane";
import Modal from "./Modal";
import DeliveryForm from "./DeliveryForm";
import { Spinner } from "./Spinner";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { saveDelivery } from "../lib/api";
import { splitScan, joinScan } from "../lib/scan";
import { totals, itemSqm, isAdhesive, num, plain } from "../lib/utils";

// Check what is SAVED in the system, one month at a time, against the scanned PDF of that month.  No Excel file needed.
const TEXT = {
  ar: { step1: "1. اختار الشهر", step2: "2. ارفع PDF الشهر ده", step3: "3. ابدأ المراجعة", start: "ابدأ المراجعة", cont: "كمّل المراجعة", deliveries: "تسليم", rolls: "الرولات", sqm: "م²", kg: "كجم", checked: "اتراجع", left: "الباقي", all: "الكل", search: "رقم الطلب أو العميل أو الرولات…", correct: "صح", correctDone: "تمت المراجعة", fix: "تصليح", page: "صفحة الـ PDF", hint: "زرار \"صح\" بيحتفظ كمان بالصفحة دي مع التسليم.", free: "صفحات لسه متربطتش", none: "مفيش حاجة هنا.", allDone: "الشهر كله اتراجع.", empty: "لسه مفيش تسليمات محفوظة.", failed: "تعذر الحفظ" },
  en: { step1: "1. Choose the month", step2: "2. Upload the PDF of that month", step3: "3. Start checking", start: "Start checking", cont: "Continue checking", deliveries: "deliveries", rolls: "Rolls", sqm: "m²", kg: "kg",
    checked: "checked", left: "Left", all: "All", search: "Order no., customer or rolls…", correct: "Correct", correctDone: "Checked", fix: "Fix", page: "PDF page", hint: "“Correct” also keeps this page on the delivery.", free: "Pages not linked yet", none: "Nothing here.", allDone: "The whole month is checked.", empty: "No saved deliveries yet.", failed: "Could not save" },
  zh: { step1: "1. 选择月份", step2: "2. 上传该月的 PDF", step3: "3. 开始核对", start: "开始核对", cont: "继续核对", deliveries: "张发货单", rolls: "卷数", sqm: "平方米", kg: "公斤",
    checked: "已核对", left: "待核对", all: "全部", search: "订单号、客户或卷数…", correct: "正确", correctDone: "已核对", fix: "修改", page: "PDF 页码", hint: "点“正确”会同时把此页保存到发货单。", free: "尚未关联的页", none: "没有内容。", allDone: "本月已全部核对。", empty: "还没有已保存的发货单。", failed: "保存失败" },
};
const DONE_KEY = "monthChecked", SCAN_KEY = "monthScans";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: kept until the page is closed */ } };
const n2 = (x) => plain(Math.round((x + 1e-9) * 100) / 100);
// a delivery that is edited later must be checked again
const sig = (d) => JSON.stringify([d.id, d.date, d.buyer, d.orderNo, d.items.map((i) => [num(i.width), num(i.length), num(i.qty), i.color, i.logo, num(i.thickness), i.viscosity, num(i.nw)])]);
const sumOf = (list) => list.reduce((a, d) => { const s = totals(d), adh = isAdhesive(d); return { qty: a.qty + s.qty, sqm: a.sqm + (adh ? 0 : s.sqm), kg: a.kg + (adh ? s.nw : 0) }; }, { qty: 0, sqm: 0, kg: 0 });
const ranges = (pages) => pages.reduce((a, p) => { const l = a[a.length - 1]; if (l && p === l[1] + 1) l[1] = p; else a.push([p, p]); return a; }, []).map(([x, y]) => (x === y ? x : `${x}–${y}`)).join(", ");

export default function MonthCheck({ list, customers, onSaved }) {
  const { lang, t, m } = useI18n(), T = TEXT[lang] || TEXT.en;
  const months = useMemo(() => [...new Set(list.map((d) => d.date.slice(0, 7)))].sort().reverse(), [list]);
  const [month, setMonth] = useState("");
  const [allScans, setAllScans] = useState(() => read(SCAN_KEY, {}));   // the PDFs of each month are remembered
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(() => new Set(read(DONE_KEY, [])));
  const [open, setOpen] = useState(false);
  const cur = month || months[0] || "";
  const deliveries = useMemo(() => list.filter((d) => d.date.startsWith(cur)).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || "").localeCompare(b.createdAt || "")), [list, cur]);
  const scans = allScans[cur] || [];
  // bound to the month that was chosen when the upload started
  const setScans = (change) => setAllScans((p) => { const n = { ...p, [cur]: typeof change === "function" ? change(p[cur] || []) : change }; write(SCAN_KEY, n); return n; });
  const mark = (d) => setDone((p) => { const n = new Set(p).add(sig(d)); write(DONE_KEY, [...n].slice(-5000)); return n; });
  const name = (ym) => `${m(Number(ym.slice(5)))} ${ym.slice(0, 4)}`;
  const count = (ds) => ds.filter((d) => done.has(sig(d))).length;
  const sum = sumOf(deliveries), checked = count(deliveries);

  if (!months.length) return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">{T.empty}</p>;
  const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
  return (
    <div className="space-y-4 text-slate-900">
      <section className={card}>
        <h3 className="mb-3 text-sm font-bold">{T.step1}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {months.map((ym) => {
            const ds = list.filter((d) => d.date.startsWith(ym)), k = count(ds);
            return (
              <button key={ym} type="button" disabled={uploading} onClick={() => setMonth(ym)} className={`rounded-xl border-2 p-3 text-start transition ${ym === cur ? "border-sky-600 bg-sky-50" : "border-slate-200 hover:border-sky-300"}`}>
                <b className="block text-sm">{name(ym)}</b>
                <span className="text-xs text-slate-500">{k} / {ds.length} {T.checked}</span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-200"><span className="block h-full bg-emerald-500" style={{ width: `${(k / ds.length) * 100}%` }} /></span>
              </button>
            );
          })}
        </div>
      </section>
      <section className={card}>
        <h3 className="mb-3 text-sm font-bold">{T.step2} · {name(cur)}</h3>
        <ScanUpload scans={scans} setScans={setScans} busy={uploading} setBusy={setUploading} />
      </section>
      <section className={`${card} flex flex-wrap items-center gap-x-8 gap-y-3`}>
        {[[deliveries.length, T.deliveries], [sum.qty, T.rolls], [sum.sqm, T.sqm], ...(sum.kg ? [[sum.kg, T.kg]] : [])].map(([v, label]) => (
          <p key={label}><b className="block text-2xl font-extrabold tabular-nums">{n2(v)}</b><span className="text-xs text-slate-500">{label}</span></p>
        ))}
        <button type="button" onClick={() => setOpen(true)} disabled={uploading || (!scans.length && !deliveries.some((d) => d.scanPath))} className="ms-auto flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base font-bold text-white hover:bg-emerald-700 disabled:opacity-40"><FileCheck2 size={20} />{checked ? T.cont : T.start} ({checked} / {deliveries.length})</button>
      </section>
      {open && <Checker T={T} title={name(cur)} deliveries={deliveries} scans={scans} done={done} mark={mark} customers={customers} onSaved={onSaved} onClose={() => setOpen(false)} t={t} />}
    </div>
  );
}

function Checker({ T, t, title, deliveries, scans, done, mark, customers, onSaved, onClose }) {
  const { error, success } = useFeedback();
  const isDone = (d) => done.has(sig(d));
  const [id, setId] = useState(() => (deliveries.find((d) => !isDone(d)) || deliveries[0])?.id);
  const [tab, setTab] = useState("left");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState({});                       // delivery id -> { file, page } chosen on this screen
  const [cursor, setCursor] = useState({ file: scans[0]?.path || "", page: 1 });   // where the person is in the PDF
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const d = deliveries.find((x) => x.id === id) || deliveries[0];

  // the page of a delivery: chosen here, else the one saved on it, else where the reader is now
  const viewOf = (x) => {
    if (picked[x.id]) return picked[x.id];
    const own = splitScan(x.scanPath);
    return own.path ? { file: own.path, page: own.page || 1 } : { file: cursor.file || scans[0]?.path || "", page: cursor.page };
  };
  const view = d ? viewOf(d) : cursor;
  const go = (file, page) => { const v = { file, page: Math.max(1, page) }; setPicked((p) => ({ ...p, [d.id]: v })); setCursor(v); };
  const select = (x) => { setCursor(view); setId(x.id); };

  const needle = q.trim().toLowerCase();
  const shown = deliveries.filter((x) => (needle ? `${x.orderNo} ${x.buyer} ${totals(x).qty}`.toLowerCase().includes(needle) : tab === "all" || !isDone(x) || x.id === d?.id));
  const at = deliveries.indexOf(d);
  const checked = deliveries.filter(isDone).length;
  const linked = new Set(deliveries.filter(isDone).map((x) => splitScan(x.scanPath)).filter((s) => s.path === view.file).map((s) => s.page || 1));
  const pages = scans.find((s) => s.path === view.file)?.pages || 0;
  const free = linked.size ? Array.from({ length: pages }, (_, k) => k + 1).filter((p) => !linked.has(p)) : [];

  const correct = async () => {
    setBusy(true);
    const scanPath = joinScan(view.file, view.page);
    try {
      if (scanPath && d.scanPath !== scanPath) { await saveDelivery({ ...d, scanPath }, false); await onSaved(); }
      mark(d);
      const next = [...deliveries.slice(at + 1), ...deliveries.slice(0, at)].find((x) => !isDone(x));
      setCursor({ file: view.file, page: pages ? Math.min(pages, view.page + 1) : view.page + 1 });
      if (next) setId(next.id);
    } catch { error(T.failed); }
    setBusy(false);
  };
  const saveEdit = async (x) => {
    try { await saveDelivery(x, false); } catch { error(T.failed); return; }
    setPicked((p) => { const n = { ...p }; delete n[x.id]; return n; });
    setEditing(null);
    await onSaved();
    success(t("savedOk"));
  };

  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); editing ? setEditing(null) : onClose(); }   // never closes the window behind
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  if (!d) return null;
  const adh = isAdhesive(d), s = totals(d);
  const step = "rounded-lg border border-slate-200 bg-white p-2 disabled:opacity-30";
  return createPortal(
    <div className="fixed inset-0 z-[55] flex flex-col bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex items-center gap-4 px-4 py-3">
          <b className="text-lg">{title}</b>
          <span className="text-sm font-bold text-emerald-700">{checked} / {deliveries.length} {T.checked}</span>
          {checked === deliveries.length && <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{T.allDone}</span>}
          <button type="button" onClick={onClose} title={t("cancel")} className="ms-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={22} /></button>
        </div>
        <div className="h-1.5 bg-slate-200"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${(checked / deliveries.length) * 100}%` }} /></div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
        <nav className="flex max-h-60 shrink-0 flex-col border-b border-slate-200 bg-white lg:max-h-none lg:w-60 lg:border-b-0 lg:border-e">
          <div className="space-y-2 p-2">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2"><Search size={14} className="text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.search} className="w-full bg-transparent py-2 text-xs outline-none" /></label>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              {["left", "all"].map((k) => <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-md py-1.5 ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{T[k]} ({k === "all" ? deliveries.length : deliveries.length - checked})</button>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {shown.map((x) => (
              <button key={x.id} type="button" onClick={() => select(x)} className={`flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-start ${x.id === d.id ? "bg-sky-50" : "hover:bg-slate-50"}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${isDone(x) ? "bg-emerald-500 text-white" : "border-2 border-slate-300"}`}>{isDone(x) && <Check size={12} />}</span>
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{x.buyer}</b><span className="block text-xs text-slate-500">{x.date.slice(5)} · {n2(totals(x).qty)} {t("roll")}</span></span>
              </button>
            ))}
            {!shown.length && <p className="p-4 text-center text-xs text-slate-400">{T.none}</p>}
          </div>
        </nav>

        <section className="flex shrink-0 flex-col border-slate-200 lg:w-[26rem] lg:border-e xl:w-[30rem]">
          <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
            <div>
              <p className="text-2xl font-bold">{d.buyer}</p>
              <p className="text-sm text-slate-500">{d.date} · <span className="font-mono">{d.orderNo || "—"}</span></p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[[s.qty, T.rolls], [adh ? s.nw : s.sqm, adh ? T.kg : T.sqm]].map(([v, label]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-3 text-center"><p className="text-4xl font-extrabold tabular-nums">{n2(v)}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
              ))}
            </div>
            <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {d.items.map((i) => (
                <li key={i.id} className="border-b border-slate-100 px-4 py-2 last:border-0">
                  <div className="flex items-baseline gap-3 font-mono"><b className="text-base">{i.width} × {i.length}</b><b className="ms-auto text-lg">× {i.qty}</b><span className="w-24 text-end text-sm text-slate-500">{adh ? `${i.nw || "—"} kg` : n2(itemSqm(i))}</span></div>
                  <p className="text-xs text-slate-500">{[i.color, num(i.thickness) ? `${i.thickness} mic` : "", i.viscosity, i.logo].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2 border-t border-slate-200 bg-white p-3">
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(d)} className="flex items-center gap-2 rounded-xl border-2 border-amber-300 px-5 py-3 font-bold text-amber-700"><Pencil size={16} />{T.fix}</button>
              <button type="button" onClick={correct} disabled={busy} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-lg font-bold text-white disabled:opacity-60 ${isDone(d) ? "bg-emerald-700" : "bg-emerald-600 hover:bg-emerald-700"}`}>{busy ? <Spinner size={18} /> : <Check size={20} />}{isDone(d) ? T.correctDone : T.correct}</button>
            </div>
            <p className="text-center text-xs text-slate-400">{T.hint}</p>
          </div>
        </section>

        <div className="flex h-[80vh] shrink-0 flex-col bg-white lg:h-auto lg:min-w-0 lg:flex-1">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-2 text-sm">
            {scans.length > 1 && <select value={view.file} onChange={(e) => go(e.target.value, 1)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">{scans.map((x) => <option key={x.path} value={x.path}>{x.name}</option>)}</select>}
            <button type="button" className={step} disabled={view.page <= 1} onClick={() => go(view.file, view.page - 1)} title={t("rvPrev")}><ChevronLeft size={18} /></button>
            <label className="flex items-center gap-2 font-semibold">{T.page}<input type="number" min="1" value={view.page} onChange={(e) => go(view.file, Number(e.target.value) || 1)} className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center font-bold" />{pages > 0 && <span className="text-slate-400">/ {pages}</span>}</label>
            <button type="button" className={step} disabled={pages > 0 && view.page >= pages} onClick={() => go(view.file, view.page + 1)} title={t("rvNext")}><ChevronRight size={18} /></button>
            {free.length > 0 && <span className="ms-auto max-w-xs truncate text-xs text-amber-700" title={ranges(free)}>{T.free}: {ranges(free)}</span>}
          </div>
          <div className="min-h-0 flex-1">{view.file ? <ScanPane bare path={joinScan(view.file, view.page)} /> : <p className="p-10 text-center text-sm text-slate-500">{t("scanPickHint")}</p>}</div>
        </div>
      </div>
      {editing && (
        <div className="relative z-[56]">
          <Modal size="max-w-7xl" title={t("editTitle")} subtitle={`${editing.date} · ${editing.orderNo || ""}`} onClose={() => setEditing(null)}>
            <DeliveryForm initial={{ ...editing, scanPath: joinScan(view.file, view.page) || editing.scanPath }} onSave={saveEdit} onCancel={() => setEditing(null)} customers={customers} />
          </Modal>
        </div>
      )}
    </div>,
    document.body
  );
}
