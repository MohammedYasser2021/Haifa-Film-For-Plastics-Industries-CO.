import React, { useMemo, useRef, useState } from "react";
import { Check, FileCheck2, FileSpreadsheet } from "lucide-react";
import { Step, Stats, Progress, bigButton, card } from "./CheckKit";
import MergeOld from "./MergeOld";
import { createPortal } from "react-dom";
import ScanUpload from "./ScanUpload";
import OldPdfReview from "./OldPdfReview";
import { joinScan } from "../lib/scan";
import { Spinner } from "./Spinner";
import { useFeedback } from "./Feedback";
import { useI18n } from "../lib/i18n";
import { saveDelivery } from "../lib/api";
import { readOrganizedFile, buildExcelRows } from "../lib/importExcel";
import { buildReview } from "../lib/review";
import { startMerge, takeBrands, mergedDelivery } from "../lib/merge";
import { totals } from "../lib/utils";

const TEXT = {
  ar: { pick: "اختار ملفات الإكسل (كل الشهور مع بعض)", diff: "مختلف", safe: "ناقص البراند بس", new: "في الملف، ملوش مقابل", onlySystem: "في السيستم بس", same: "متطابق", bulk: "إضافة البراندات للكل", bulkAsk: "أسماء البراندات بس هي اللي هتتضاف، والأسعار مش هتتلمس. حمّل نسخة احتياطية الأول. تكمل؟", open: "قارن وصلح", done: "تمت المراجعة", undo: "إلغاء المراجعة", showDone: "عرض اللي اتراجع", add: "إضافة للسيستم", addAsk: "اتأكد إنه مش محفوظ بتاريخ أو رقم تاني. تضيفه؟", unsure: "فيه تسليم محفوظ شبهه، بس ممكن يكون مختلف.", bad: "فيه أخطاء: صلحه من تبويب الاستيراد.", month: "الشهر", rolls: "الرولات (الملف / السيستم)", sqm: "م² (الملف / السيستم)", left: "باقي للمراجعة", step1: "1. اختار ملفات الإكسل (كل الشهور مع بعض)", step2: "2. ارفع الـ PDF الممسوح", step3: "3. ابدأ المراجعة", start: "ابدأ المراجعة", cont: "كمّل المراجعة", deliveries: "تسليم", allMonths: "كل الشهور", correct: "صح", hint: "زرار \"صح\" بيحتفظ كمان بصفحة الـ PDF المعروضة مع التسليم.", failed: "تعذر الحفظ", badFile: "تعذرت قراءة الملفات.", note: "علامات \"تمت المراجعة\" محفوظة على الكمبيوتر والمتصفح ده بس." },
  en: { pick: "Choose the Excel files (all months together)", diff: "Different", safe: "Only the brand is missing", new: "In file, no match", onlySystem: "In system only", same: "Identical",
    bulk: "Add the brands to all", bulkAsk: "Only the brand names are added; prices are not touched. Download a backup first. Continue?", open: "Compare and fix", done: "Reviewed", undo: "Not reviewed", showDone: "Show reviewed", add: "Add to system",
    addAsk: "Make sure it is not already saved under another date or number. Add it?", unsure: "A saved delivery looks alike, but it may be a different one.", bad: "Has errors: fix it from the Import tab.", month: "Month", rolls: "rolls (file / system)", sqm: "m² (file / system)", left: "left to review", step1: "1. Choose the Excel files (all months together)", step2: "2. Upload the scanned PDF", step3: "3. Start checking", start: "Start checking", cont: "Continue checking", deliveries: "deliveries", allMonths: "All months", correct: "Correct", hint: "“Correct” also keeps the shown PDF page on the delivery.", failed: "Could not save", badFile: "Could not read the files.", note: "“Reviewed” marks are kept on this computer and browser only." },
  zh: { pick: "选择 Excel 文件（所有月份一起）", diff: "有差异", safe: "只缺品牌", new: "文件中有，系统中无对应", onlySystem: "仅系统中有", same: "一致",
    bulk: "全部添加品牌", bulkAsk: "只添加品牌名称，单价不变。请先下载备份。是否继续？", open: "对比并修改", done: "已核对", undo: "取消核对", showDone: "显示已核对", add: "添加到系统",
    addAsk: "请确认它没有以其他日期或编号保存过。要添加吗？", unsure: "有一张已保存的发货单相似，但可能不是同一张。", bad: "有错误：请在导入页处理。", month: "月份", rolls: "卷数（文件 / 系统）", sqm: "平方米（文件 / 系统）", left: "张待核对", step1: "1. 选择 Excel 文件（所有月份一起）", step2: "2. 上传扫描 PDF", step3: "3. 开始核对", start: "开始核对", cont: "继续核对", deliveries: "张发货单", allMonths: "所有月份", correct: "正确", hint: "点“正确”会同时把当前 PDF 页保存到发货单。", failed: "保存失败", badFile: "无法读取文件。", note: "“已核对”标记仅保存在本机当前浏览器。" },
};
const TYPES = ["diff", "safe", "new", "onlySystem", "same"];
const load = () => { try { return new Set(JSON.parse(localStorage.getItem("reviewDone")) || []); } catch { return new Set(); } };

export default function ReviewOld({ list, customers, onSaved }) {
  const { lang, t, m } = useI18n(), T = TEXT[lang] || TEXT.en;
  const { success, error, confirm } = useFeedback();
  const input = useRef(null);
  const [records, setRecords] = useState(null);
  const [tab, setTab] = useState("diff");
  const [done, setDone] = useState(load);
  const [showDone, setShowDone] = useState(false);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [scans, setScans] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [viewing, setViewing] = useState(null);      // { key, at } of the delivery shown beside the PDF
  const [month, setMonth] = useState("");
  const [names, setNames] = useState([]);
  const [links, setLinks] = useState({});            // unit key -> { file, page } chosen by hand
  // recalculated after every save, so a fixed delivery moves to "identical" by itself
  const review = useMemo(() => records && buildReview(buildExcelRows(records, { customers, existing: list }).rows, list), [records, list, customers]);

  const read = async (files) => {
    setNames(files.map((f) => f.name));
    setMonth("");
    setBusy(true);
    try {
      setRecords((await Promise.all(files.map(async (f) => (await readOrganizedFile(f)).map((r) => ({ ...r, ref: `${f.name.replace(/\.xlsx$/i, "")}·${r.ref}` }))))).flat());
    } catch { error(T.badFile); }
    setBusy(false);
  };
  const mark = (key, on) => setDone((p) => {
    const n = new Set(p); on ? n.add(key) : n.delete(key);
    try { localStorage.setItem("reviewDone", JSON.stringify([...n])); } catch { /* the marks then last until the page is closed */ }
    return n;
  });
  const run = async (work) => {
    setBusy(true);
    let ok = false;
    try { await work(); ok = true; success(t("savedOk")); } catch { error(T.failed); }
    await onSaved();
    setBusy(false);
    return ok;
  };
  const dateOf = (u) => (u.file || u.saved).date;
  const all = (review?.units || []).filter((u) => dateOf(u).startsWith(month)).sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  const isDone = (u) => u.type === "same" || done.has(u.key);
  const of = (type) => all.filter((u) => u.type === type);
  const pending = (type) => of(type).filter((u) => !isDone(u));
  const bulk = async () => {
    if (!(await confirm({ title: T.bulk, message: T.bulkAsk, confirmText: T.bulk, hint: false }))) return;
    await run(async () => { for (const u of pending("safe")) await saveDelivery(mergedDelivery(takeBrands(startMerge(u.saved, u.file), u.file), u.saved, u.file), false); });
  };
  const add = async (u) => {
    if (!(await confirm({ title: T.add, message: T.addAsk, confirmText: T.add, hint: false }))) return false;
    return run(() => saveDelivery({ ...u.file, scanPath: scanOf(u) }, true));
  };
  const visible = of(tab).filter((u) => showDone || !done.has(u.key));
  const found = viewing ? all.findIndex((u) => u.key === viewing.key) : -1;
  const at = found >= 0 ? found : Math.min(viewing?.at || 0, all.length - 1);   // an added delivery gets a new key: stay at the same place
  const current = viewing ? all[at] : null;
  const linkOf = (u) => {
    const base = (s) => s.replace(/\.[^.]+$/, "").toLowerCase();
    const same = u.row && scans.find((s) => u.row.pages[0].toLowerCase().startsWith(`${base(s.name)}·`));
    const own = links[u.key];
    const file = scans.find((s) => s.path === own?.file) || same || (scans.length === 1 ? scans[0] : null);
    const later = u.row?.split && u.row.split.indexOf(u.file) > 0;   // parts of one note share its page
    return { file: file?.path || "", page: own ? own.page : u.row?.page || (later ? u.row.page : "") || "" };
  };
  const scanOf = (u) => { const l = linkOf(u); return joinScan(l.file, l.page); };
  const show = (key) => setViewing({ key, at: all.findIndex((u) => u.key === key) });
  const next = (u) => { const i = all.indexOf(u), x = [...all.slice(i + 1), ...all.slice(0, i)].find((y) => !isDone(y)); if (x) show(x.key); };
  // the page the person is looking at, when it is not yet the one saved on the delivery
  const toKeep = (u) => (u.saved && linkOf(u).page && scanOf(u) && u.saved.scanPath !== scanOf(u) ? scanOf(u) : "");
  const correct = async (u) => {
    const scanPath = toKeep(u);
    if (scanPath) {
      setBusy(true);
      try { await saveDelivery({ ...u.saved, scanPath }, false); await onSaved(); } catch { error(T.failed); setBusy(false); return; }
      setBusy(false);
    }
    if (u.type !== "same") mark(u.key, true);
    next(u);
  };
  const addAndNext = async (u) => { if (await add(u)) next(u); };
  const btn = "rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50";
  const ghost = `${btn} border border-slate-200 text-slate-600 hover:bg-slate-50`;

  const total = all.length, checked = all.filter(isDone).length;
  const rolls = all.reduce((n, u) => n + (u.file ? totals(u.file).qty : 0), 0);
  const monthName = (k) => `${m(Number(k.slice(5)))} ${k.slice(0, 4)}`;
  return (
    <div className="space-y-4 text-sm text-slate-900">
      <Step title={T.step1}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className={bigButton}>{busy ? <Spinner size={18} /> : <FileSpreadsheet size={20} />}{t("excelPick")}</button>
          <input ref={input} type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) read(f); }} />
          {names.map((n) => <span key={n} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">{n}</span>)}
        </div>
      </Step>
      <Step title={T.step2}><ScanUpload scans={scans} setScans={setScans} busy={uploading} setBusy={setUploading} /></Step>
      {review && <>
        <Step title={T.step3}>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {[["", null], ...review.months].map(([k, v]) => {
              const us = review.units.filter((u) => dateOf(u).startsWith(k)), n = us.filter(isDone).length;
              const bad = v && (v.file[0] !== v.system[0] || Math.abs(v.file[1] - v.system[1]) > 1);
              return (
                <button key={k} type="button" onClick={() => setMonth(k)} className={`rounded-xl border-2 p-3 text-start transition ${month === k ? "border-sky-600 bg-sky-50" : "border-slate-200 hover:border-sky-300"}`}>
                  <b className="block text-sm">{k ? monthName(k) : T.allMonths}</b>
                  <span className="mb-2 block text-xs text-slate-500">{n} / {us.length}</span>
                  <Progress done={n} total={us.length} />
                  {v && <span className={`mt-2 block text-[11px] ${bad ? "font-bold text-red-600" : "text-slate-500"}`}>{T.rolls}: {v.file[0]} / {v.system[0]}<br />{T.sqm}: {Math.round(v.file[1])} / {Math.round(v.system[1])}</span>}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            <Stats items={[[total, T.deliveries], [rolls, t("rvRolls")], [total - checked, T.left]]} />
            <button type="button" disabled={!total || uploading} onClick={() => show((all.find((u) => !isDone(u)) || all[0]).key)} className={`${bigButton} ms-auto`}><FileCheck2 size={20} />{checked ? T.cont : T.start} ({checked} / {total})</button>
          </div>
        </Step>
        <section className={card}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {TYPES.map((k) => <button key={k} onClick={() => setTab(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${tab === k ? "border-sky-600 bg-sky-50 text-sky-700" : "border-slate-200"}`}>{T[k]} ({k === "same" ? of(k).length : pending(k).length})</button>)}
            <label className="ms-auto flex items-center gap-1.5 text-xs"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />{T.showDone}</label>
            {tab === "safe" && pending("safe").length > 0 && <button disabled={busy} onClick={bulk} className={`${btn} bg-sky-600 text-white`}>{T.bulk} ({pending("safe").length})</button>}
          </div>
          <ul className="divide-y divide-slate-100">
            {visible.map((u) => {
              const d = u.file || u.saved;
              return (
                <li key={u.key} className="flex flex-wrap items-center gap-2 py-2">
                  <button type="button" onClick={() => show(u.key)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-start hover:bg-slate-50">
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${isDone(u) ? "bg-emerald-500 text-white" : "border-2 border-slate-300"}`}>{isDone(u) && <Check size={12} />}</span>
                    <span className="min-w-0">
                      <b className="block truncate">{d.buyer} <span className="font-normal text-slate-500">{d.notes}</span></b>
                      <span className="block text-xs text-slate-500">{d.date} · <span className="font-mono">{d.orderNo || "—"}</span> · {t("qty")}: {u.file ? totals(u.file).qty : "—"} / {u.type !== "new" ? totals(u.saved).qty : "—"}</span>
                    </span>
                  </button>
                  {u.changed.map((f) => <span key={f} className="rounded-full bg-[#fcd34d] px-2 text-xs text-[#451a03]">{t({ size: "cmpSize", gw: "cmpGw", nw: "cmpNw", color: "cmpColor", logo: "cmpLogo", brand: "brandTitle", viscosity: "cmpVisc", thickness: "cmpThick", price: "cmpPrice" }[f] || f)}</span>)}
                  {u.type === "new" && u.saved && <span className="text-xs text-red-600">{T.unsure}</span>}
                  {u.type === "new" && u.row.status === "error" && <span className="text-xs text-red-600">{T.bad}</span>}
                  {u.saved && u.file && <button disabled={busy} onClick={() => setOpen(u)} className={`${btn} bg-sky-600 text-white`}>{T.open}</button>}
                  {u.type === "new" && u.row.status !== "error" && <button disabled={busy} onClick={() => add(u)} className={ghost}>{T.add}</button>}
                  {u.type !== "same" && <button onClick={() => mark(u.key, !done.has(u.key))} className={ghost}>{done.has(u.key) ? T.undo : `✓ ${T.done}`}</button>}
                </li>
              );
            })}
          </ul>
        </section>
        <p className="text-xs text-slate-500">{T.note}</p>
      </>}
      {current && (() => {
        const scan = scanOf(current) || current.saved?.scanPath || "";
        return <OldPdfReview units={all} at={at} T={T} isDone={isDone} onSelect={show} paused={!!open} onClose={() => (open ? setOpen(null) : setViewing(null))}
          scan={scan} link={linkOf(current)} onLink={(patch) => setLinks((p) => ({ ...p, [current.key]: { ...linkOf(current), ...patch } }))} scans={scans}
          actions={{
            open: current.saved && current.file && !busy ? () => setOpen(current) : null,
            add: current.type === "new" && current.row.status !== "error" && !busy ? () => addAndNext(current) : null,
            correct: !busy && (current.type !== "same" || toKeep(current)) ? () => correct(current) : null,
            undo: done.has(current.key) ? () => mark(current.key, false) : null,
          }} />;
      })()}
      {open && createPortal(
        <div className="relative z-[56]">
          <MergeOld saved={{ ...open.saved, scanPath: open.saved.scanPath || scanOf(open) }} file={open.file} customers={customers} onClose={() => setOpen(null)}
            onSave={async (d) => { if (!(await run(() => saveDelivery(d, false)))) return; mark(open.key, true); setOpen(null); if (viewing) next(open); }} />
        </div>, document.body
      )}
    </div>
  );
}
