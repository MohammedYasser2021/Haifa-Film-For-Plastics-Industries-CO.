import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, FileCheck2, FileText, Pencil } from "lucide-react";
import CheckScreen, { Step, Progress, PageBar, bigButton, n2 } from "./CheckKit";
import Modal from "./Modal";
import DeliveryForm from "./DeliveryForm";
import { Spinner } from "./Spinner";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { saveDelivery } from "../lib/api";
import { uploadScan, pdfPageCount, MAX_MB } from "../lib/filesApi";
import { splitScan, joinScan } from "../lib/scan";
import { normName } from "../lib/customers";
import { totals, itemSqm, isAdhesive } from "../lib/utils";

const TEXT = {
  ar: { s1: "1. اختار العميل", s2: "2. ارفع PDF كل شهر وبعدين راجع", pick: "اختار عميل…", up: "رفع PDF", swap: "تغيير الـ PDF", open: "مراجعة", all: "كل الشهور", correct: "صح", done: "تمت المراجعة", undo: "إلغاء المراجعة", edit: "تعديل", nextMonth: "الشهر اللي بعده", title: "مراجعة العميل", failed: "تعذر الحفظ", note: "علامات المراجعة و PDF كل شهر محفوظين على الكمبيوتر والمتصفح ده بس." },
  en: { s1: "1. Choose the customer", s2: "2. Upload each month's PDF, then review", pick: "Choose a customer…", up: "Upload PDF", swap: "Change PDF", open: "Review", all: "All months", correct: "Correct", done: "Reviewed", undo: "Not reviewed", edit: "Edit", nextMonth: "Next month", title: "Customer review", failed: "Could not save", note: "Review marks and each month's PDF are remembered on this computer and browser only." },
  zh: { s1: "1. 选择客户", s2: "2. 上传每个月的 PDF 后核对", pick: "选择客户…", up: "上传 PDF", swap: "更换 PDF", open: "核对", all: "所有月份", correct: "正确", done: "已核对", undo: "取消核对", edit: "修改", nextMonth: "下个月", title: "按客户核对", failed: "保存失败", note: "核对标记和每月的 PDF 仅保存在本机当前浏览器。" },
};
const read = (k, empty) => { try { return JSON.parse(localStorage.getItem(k)) || empty; } catch { return empty; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* lasts until the page is closed */ } };
const keyOf = (d) => d.customerId || normName(d.buyer);
const monthOf = (d) => d.date.slice(0, 7);

// All deliveries of one customer, month after month, each month beside its own PDF.
export default function CustomerReview({ list, customers, onSaved }) {
  const { lang, t, m } = useI18n(), T = TEXT[lang] || TEXT.en;
  const { success, error } = useFeedback();
  const input = useRef(null), target = useRef("");
  const [who, setWho] = useState(() => read("custReviewWho", ""));
  const [month, setMonth] = useState("");          // "" = all months
  const [active, setActive] = useState(null);      // id of the delivery on screen
  const [pdfs, setPdfs] = useState(() => read("custReviewPdf", {}));   // "customer|month" -> { name, path, pages }
  const [done, setDone] = useState(() => new Set(read("custReviewDone", [])));
  const [pages, setPages] = useState({});          // delivery id -> page chosen by hand
  const [last, setLast] = useState({});            // pdf path -> last page looked at
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState("");

  const names = new Map();
  list.forEach((d) => {
    const k = keyOf(d), c = customers.find((x) => x.id === d.customerId);
    const name = c ? (lang === "zh" ? c.nameZh || c.nameEn : c.nameEn) : d.buyer;
    names.set(k, { name, n: (names.get(k)?.n || 0) + 1 });
  });
  const mine = list.filter((d) => keyOf(d) === who).sort((a, b) => a.date.localeCompare(b.date) || String(a.orderNo).localeCompare(String(b.orderNo)));
  const months = [...new Set(mine.map(monthOf))];
  const shown = month ? mine.filter((d) => monthOf(d) === month) : mine;
  const current = active && (shown.find((d) => d.id === active) || shown[0]);
  const monthName = (k) => `${m(Number(k.slice(5)))} ${k.slice(0, 4)}`;
  const count = (ds) => ds.filter((d) => done.has(d.id)).length;

  const choose = (k) => { setWho(k); keep("custReviewWho", k); setMonth(""); };
  const pickPdf = (mk) => { target.current = `${who}|${mk}`; input.current.click(); };
  const upload = async (f) => {
    const key = target.current;
    if (f.size > MAX_MB * 1024 * 1024) return error(`${f.name}: ${t("scanTooBig")}`);
    setUploading(key);
    try {
      const path = await uploadScan(f), n = await pdfPageCount(f).catch(() => 0);
      setPdfs((p) => { const next = { ...p, [key]: { name: f.name, path, pages: n } }; keep("custReviewPdf", next); return next; });
      setPages({});   // pages chosen on another file no longer apply
    } catch { error(`${f.name}: ${t("scanUploadFail")}`); }
    setUploading("");
  };
  const openAt = (mk) => { const ds = mk ? mine.filter((d) => monthOf(d) === mk) : mine; setMonth(mk); setActive((ds.find((d) => !done.has(d.id)) || ds[0]).id); };
  const mark = (id, on) => setDone((p) => { const n = new Set(p); on ? n.add(id) : n.delete(id); keep("custReviewDone", [...n]); return n; });

  // the PDF of the delivery's month wins over the scan already saved on it
  const linkOf = (d) => {
    const saved = splitScan(d.scanPath), pdf = pdfs[`${who}|${monthOf(d)}`];
    const file = pdf?.path || saved.path;
    return { file, pdf, page: pages[d.id] ?? (((file === saved.path && saved.page) || last[file]) || (file ? 1 : "")) };
  };
  const goPage = (d, file, page) => { setPages((p) => ({ ...p, [d.id]: page })); setLast((p) => ({ ...p, [file]: page })); };
  const next = (d) => { const i = shown.indexOf(d), x = [...shown.slice(i + 1), ...shown.slice(0, i)].find((y) => !done.has(y.id)); if (x) setActive(x.id); };
  // "Correct" keeps the PDF page on the delivery only when the page was chosen by hand
  const correct = async (d) => {
    const { file, page } = linkOf(d), scanPath = pages[d.id] ? joinScan(file, page) : "";
    if (scanPath && scanPath !== d.scanPath) {
      setBusy(true);
      try { await saveDelivery({ ...d, scanPath }, false); await onSaved(); } catch { setBusy(false); return error(T.failed); }
      setBusy(false);
    }
    mark(d.id, true);
    next(d);
  };
  const save = async (d) => {
    try { await saveDelivery(d, false); await onSaved(); setEditing(null); success(t("savedOk")); }
    catch (e) { error(e.message === "CONFLICT" ? t("conflict") : t("saveError")); }
  };

  const screen = () => {
    const d = current, link = linkOf(d), mk = monthOf(d), s = totals(d), adh = isAdhesive(d);
    const items = shown.map((x) => ({ id: x.id, done: done.has(x.id), title: `${x.date} · ${x.orderNo || "—"}`, sub: `${n2(totals(x).qty)} ${t("roll")}`, find: `${x.date} ${x.orderNo} ${totals(x).qty}` }));
    const later = months.find((k) => k > month && count(mine.filter((x) => monthOf(x) === k)) < mine.filter((x) => monthOf(x) === k).length);
    const bar = (
      <>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-2 text-sm">
          <b>{monthName(mk)}</b><span className="truncate text-xs text-slate-500">{link.pdf?.name}</span>
          <button type="button" disabled={!!uploading} onClick={() => pickPdf(mk)} className="ms-auto flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{uploading ? <Spinner size={14} /> : <FileText size={14} />}{link.pdf ? T.swap : T.up}</button>
        </div>
        {link.file && <PageBar file={link.file} page={link.page} scans={link.pdf ? [link.pdf] : []} onLink={(p) => goPage(d, link.file, p.page)} />}
      </>
    );
    return (
      <CheckScreen title={`${T.title}: ${names.get(who)?.name}`} items={items} activeId={d.id} onSelect={setActive} paused={!!editing}
        onClose={() => (editing ? setEditing(null) : setActive(null))} onEnter={busy ? null : () => correct(d)}
        scan={joinScan(link.file, link.page)} pageBar={bar}
        headerExtra={<>
          <select value={month} onChange={(e) => openAt(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"><option value="">{T.all}</option>{months.map((k) => <option key={k} value={k}>{monthName(k)}</option>)}</select>
          {month && later && count(shown) === shown.length && <button type="button" onClick={() => openAt(later)} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white">{T.nextMonth}: {monthName(later)}</button>}
        </>}
        buttons={<>
          <button type="button" onClick={() => setEditing(d)} className="flex items-center gap-2 rounded-xl border-2 border-amber-300 px-4 py-3 font-bold text-amber-700"><Pencil size={16} />{T.edit}</button>
          <button type="button" disabled={busy} onClick={() => correct(d)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-lg font-bold text-white disabled:opacity-50"><CheckCircle2 size={20} />{done.has(d.id) ? T.done : T.correct}</button>
          {done.has(d.id) && <button type="button" onClick={() => mark(d.id, false)} className="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-600">{T.undo}</button>}
        </>}>
        <div>
          <p className="text-2xl font-bold">{d.date}</p>
          <p className="font-mono text-sm text-slate-500">{d.orderNo || "—"}</p>
        </div>
        <p className="text-xl font-extrabold tabular-nums">{n2(s.qty)} {t("roll")} · {n2(adh ? s.nw : s.sqm || s.other)} {adh ? "kg" : s.sqm ? "m²" : d.unitName}</p>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm">
          {d.items.map((i, k) => (
            <div key={k} className="border-b border-slate-100 px-3 py-2 last:border-0">
              <span className="font-mono font-semibold">{i.width} × {i.length}</span><b className="ms-2 font-mono">× {i.qty}</b>
              <span className="ms-2 text-xs text-slate-500">{adh ? `${i.nw || "—"} kg` : `${n2(itemSqm(i))} m²`}</span>
              <span className="block text-xs text-slate-500">{[i.color, i.thickness && `${i.thickness} mic`, i.viscosity, i.logo].filter(Boolean).join(" · ")}</span>
            </div>
          ))}
        </div>
        {d.notes && <p className="text-sm text-slate-500">{d.notes}</p>}
      </CheckScreen>
    );
  };

  return (
    <div className="space-y-4 text-sm text-slate-900">
      <input ref={input} type="file" accept=".pdf" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) upload(f); }} />
      <Step title={T.s1}>
        <select value={who} onChange={(e) => choose(e.target.value)} className="w-full max-w-md rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-semibold">
          <option value="">{T.pick}</option>
          {[...names].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, v]) => <option key={k} value={k}>{v.name} ({v.n})</option>)}
        </select>
      </Step>
      {mine.length > 0 && <Step title={T.s2}>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {months.map((k) => {
            const ds = mine.filter((d) => monthOf(d) === k), pdf = pdfs[`${who}|${k}`];
            return (
              <div key={k} className="space-y-2 rounded-xl border-2 border-slate-200 p-3">
                <b className="block">{monthName(k)}</b>
                <span className="block text-xs text-slate-500">{count(ds)} / {ds.length}</span>
                <Progress done={count(ds)} total={ds.length} />
                <button type="button" disabled={!!uploading} onClick={() => pickPdf(k)} title={pdf?.name} className="flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-xs disabled:opacity-50">{uploading === `${who}|${k}` ? <Spinner size={14} /> : <FileText size={14} />}<span className="truncate">{pdf ? `${T.swap}: ${pdf.name}` : T.up}</span></button>
                <button type="button" onClick={() => openAt(k)} className="w-full rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white">{T.open}</button>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={() => openAt("")} className={`${bigButton} mt-4`}><FileCheck2 size={20} />{T.all} ({count(mine)} / {mine.length})</button>
        <p className="mt-3 text-xs text-slate-500">{T.note}</p>
      </Step>}
      {current && screen()}
      {editing && createPortal(
        <div className="relative z-[60]">
          <Modal size="max-w-7xl" title={t("editTitle")} subtitle={editing.orderNo} onClose={() => setEditing(null)}>
            <DeliveryForm initial={editing} onSave={save} onCancel={() => setEditing(null)} customers={customers} />
          </Modal>
        </div>, document.body
      )}
    </div>
  );
}
