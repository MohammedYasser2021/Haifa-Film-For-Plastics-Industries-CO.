import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Download, Upload, Trash2, FileSpreadsheet, FileText, ClipboardList, Wind, Printer, Paintbrush, ChevronRight, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { PageLoader } from "./Spinner";
import Modal from "./Modal";
import PageBanner from "./SectionArt";
import ProdRange from "./ProdRange";
import ProdFilters, { emptyProdFilters, applyProdFilters, stageTypes } from "./ProdFilters";
import ProductionForm from "./ProductionForm";
import ProductionExport from "./ProductionExport";
import ProductionImport from "./ProductionImport";
import { fetchEntries, saveEntry, deleteEntry, deleteEntries } from "../lib/productionApi";
import { saveCustomer } from "../lib/api";
import { buildCustomerOptions, makeCreateCustomer } from "../lib/customers";
import { STAGES, STAGE_KEYS, emptyEntry, summarize, presetRange, inRange, todayIso, fmtN, fill, hasVal } from "../lib/production";
import { exportProduction } from "../lib/productionExcel";
import { exportProductionPdf } from "../lib/productionPdf";
import { dateText } from "../lib/utils";

const card = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";
const TAB = { sky: "border-sky-500 bg-sky-50 text-sky-700", amber: "border-amber-500 bg-amber-50 text-amber-700", emerald: "border-emerald-500 bg-emerald-50 text-emerald-700" };
const STAT_TOP = { sky: "border-t-sky-500", amber: "border-t-amber-500", emerald: "border-t-emerald-500" };
const ICON = { blow: Wind, print: Printer, coat: Paintbrush };
const SEED_CATS = ["透明膜原膜", "乳白膜原膜", "黑白膜原膜", "透明印字膜", "乳白印字膜", "黑白印字膜"];

export default function ProductionPage({ role, customers, onCustomersChanged }) {
  const { t, lang } = useI18n();
  const { success, error, confirm } = useFeedback();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [stage, setStage] = useState("blow");
  const [range, setRange] = useState(() => presetRange("month"));
  const [modal, setModal] = useState(null);   // {type:"form", entry} | {type:"export"} | {type:"import"}
  const [flt, setFlt] = useState(emptyProdFilters);
  const [selected, setSelected] = useState(() => new Set());   // ids ticked in the list (owner / admin)
  const canDelete = ["owner", "admin"].includes(role);
  const canImport = ["owner", "admin"].includes(role);

  const reload = useCallback(async () => {
    try { setEntries(await fetchEntries()); setMsg(""); }
    catch (e) { setMsg(["42P01", "PGRST205"].includes(e?.code) ? t("p_setup") : t("loadError")); }
    setLoading(false);
  }, [t]);
  useEffect(() => { reload(); window.addEventListener("focus", reload); return () => window.removeEventListener("focus", reload); }, [reload]);

  const inPeriod = useMemo(() => entries.filter((e) => inRange(e.date, range)), [entries, range]);
  const stageDays = useMemo(() => inPeriod.filter((e) => e.stage === stage).sort((a, b) => b.date.localeCompare(a.date)), [inPeriod, stage]);
  const st = STAGES[stage];

  // typing suggestions: what was written before (+ customers of the system)
  const suggest = useMemo(() => {
    const count = (m, v) => { if (hasVal(v)) m.set(String(v).trim(), (m.get(String(v).trim()) || 0) + 1); };
    const cats = new Map(SEED_CATS.map((c) => [c, 0])), specs = new Map(), custs = new Map();
    customers.forEach((c) => custs.set(c.nameEn, 1e6));
    entries.forEach((e) => e.lines.forEach((l) => { ["type", "rawType", "outType"].forEach((k) => count(cats, l[k])); ["spec", "rawSpec", "outSpec"].forEach((k) => count(specs, l[k])); count(custs, l.customer); }));
    const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([v]) => v);
    return { cats: top(cats, 60), specs: top(specs, 300), custs: top(custs, 200) };
  }, [entries, customers]);

  // Customer dropdown: registered customers + names already written in old rows (no duplicates); "add new" saves the customer in the customer list for every next record
  const custOptions = useMemo(() => buildCustomerOptions({ customers, lines: entries.flatMap((e) => e.lines), lang }), [customers, entries, lang]);
  const optRef = useRef(custOptions);
  optRef.current = custOptions;
  const creator = useMemo(() => makeCreateCustomer({ getOptions: () => optRef.current, save: saveCustomer, afterSave: async () => { await onCustomersChanged?.(); } }), [onCustomersChanged]);
  const createCustomer = useCallback(async (text) => {
    const r = await creator(text);
    if (r.status === "created") { success(`${t("p_customerAdded")}: ${r.value}`); return r.value; }
    if (r.status === "exists") { success(t("p_customerExistsPick")); return r.value; }
    error(r.status === "invalid" ? t("p_customerInvalid") : t("saveError"));
    return null;
  }, [creator, success, error, t]);
  const suggestAll = useMemo(() => ({ ...suggest, custOptions, createCustomer }), [suggest, custOptions, createCustomer]);

  // filters (same idea as the deliveries list): search / customer / film type / spec.  rows = [{ entry, shown }]
  const types = useMemo(() => stageTypes(stageDays, stage), [stageDays, stage]);
  const rows = useMemo(() => applyProdFilters(stageDays, stage, flt, custOptions), [stageDays, stage, flt, custOptions]);
  const list = useMemo(() => rows.map((r) => r.entry), [rows]);
  const sum = useMemo(() => summarize(stage, rows.map((r) => r.shown)), [stage, rows]);
  const rowFiltered = !!(flt.customer || flt.type || flt.spec.trim() || flt.q.trim());
  const pickStage = (k) => { setStage(k); setFlt((f) => ({ ...f, type: "", spec: "" })); setSelected(new Set()); };
  useEffect(() => setSelected((p) => { const ids = new Set(entries.map((e) => e.id)); const n = new Set([...p].filter((id) => ids.has(id))); return n.size === p.size ? p : n; }), [entries]);   // forget ids that no longer exist

  const close = useCallback(() => setModal(null), []);
  const isNew = (e) => !entries.some((x) => x.id === e.id);
  const openDay = (date) => { const ex = entries.find((e) => e.stage === stage && e.date === date); setModal({ type: "form", entry: ex || emptyEntry(stage, date) }); };

  // picking a date that already has a record in a NEW form opens that record instead
  const onDate = (date) => {
    if (!modal?.entry || !isNew(modal.entry)) return;
    const ex = entries.find((e) => e.stage === modal.entry.stage && e.date === date);
    if (ex) { setModal({ type: "form", entry: ex }); success(t("p_exists")); }
  };

  const save = async (e) => {
    try { await saveEntry(e, isNew(e)); await reload(); close(); success(t("savedOk")); }
    catch (err) { error(err.message === "CONFLICT" ? t("p_conflict") : err.message === "EXISTS" ? t("p_duplicateDay") : t("saveError")); }
  };
  const remove = async (e) => {
    const ok = await confirm({ title: t("p_deleteTitle"), message: fill(t("p_deleteMsg"), t(`p_${e.stage}`), e.date), confirmText: t("yesDelete"), danger: true });
    if (!ok) return;
    try { await deleteEntry(e.id); await reload(); success(t("deletedOk")); }
    catch (err) { error(err.message === "DENIED" ? t("onlyAdmin") : t("saveError")); }
  };
  const toggleOne = (id) => setSelected((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allTicked = list.length > 0 && list.every((e) => selected.has(e.id));
  const toggleAll = () => setSelected((p) => { const n = new Set(p); list.forEach((e) => (allTicked ? n.delete(e.id) : n.add(e.id))); return n; });
  const removeMany = async (ids, titleKey, msgKey, twice) => {
    if (!ids.length) return;
    const what = t(`p_${stage}`);
    if (!(await confirm({ title: t(titleKey), message: fill(t(msgKey), String(ids.length), what), confirmText: t("yesDelete"), danger: true }))) return;
    if (twice && !(await confirm({ title: t("deleteAllAgainTitle"), message: fill(t("p_deleteAllAgainMsg"), String(ids.length)), confirmText: t("yesDelete"), danger: true }))) return;
    try { const n = await deleteEntries(ids); setSelected(new Set()); await reload(); success(`${t("deletedN")}: ${n}`); }
    catch (err) { error(err.message === "DENIED" ? t("onlyAdmin") : t("saveError")); }
  };
  const dayExcel = async (e) => {
    try { await exportProduction({ entries, stages: [e.stage], from: e.date, to: e.date, repeatDate: false, summary: false, headerLang: lang === "zh" ? "zh" : "en", customers }); success(t("downloaded")); }
    catch { error(t("exportError")); }
  };

  const dayPdf = async (e) => {
    try { await exportProductionPdf({ entries, stages: [e.stage], from: e.date, to: e.date, repeatDate: false, summary: false, headerLang: lang === "zh" ? "zh" : "en", customers }); success(t("downloaded")); }
    catch { error(t("exportError")); }
  };

  const btn = "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition sm:px-4 sm:py-2.5";
  return (
    <div className="space-y-5">
      <PageBanner art={stage} title={`${t("navProduction")} · ${t(`p_${stage}`)}`} sub={t("productionSub")} hideTitleOnMobile={false}>
        <button onClick={() => openDay(todayIso())} className={`${btn} bg-amber-400 text-slate-900 shadow-sm hover:bg-amber-300`}><Plus size={18} /><span>{t("p_newEntry")}</span></button>
        <button onClick={() => setModal({ type: "export" })} className={`${btn} border border-white/25 bg-white/10 text-white hover:bg-white/20`}><Download size={16} /><span>{t("p_export")}</span></button>
        {canImport && <button onClick={() => setModal({ type: "import" })} className={`${btn} border border-white/25 bg-white/10 text-white hover:bg-white/20`}><Upload size={16} /><span>{t("p_import")}</span></button>}
      </PageBanner>

      {msg && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</div>}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {STAGE_KEYS.map((k) => {
          const Icon = ICON[k];
          return (
            <button key={k} onClick={() => pickStage(k)} aria-pressed={stage === k} className={`flex flex-col items-center gap-0.5 rounded-2xl border-2 px-2 py-3 text-center transition active:scale-[.98] sm:px-4 ${stage === k ? `${TAB[STAGES[k].tone]} shadow-sm` : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
              <Icon size={22} className="mb-0.5" />
              <span className="block text-sm font-semibold leading-tight sm:text-base">{t(`p_${k}`)}</span>
              <span className="block text-xs opacity-70">{inPeriod.filter((e) => e.stage === k).length} {t("p_days")}</span>
            </button>
          );
        })}
      </div>

      <div className={`${card} p-4`}><ProdRange value={range} onChange={setRange} /></div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {st.stats.map(([lab, get]) => (
          <div key={lab} className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-3 shadow-sm sm:p-4 ${STAT_TOP[st.tone]}`}>
            <p className="truncate text-xs text-slate-500">{t(lab)}</p><p className="mt-0.5 truncate text-xl font-bold tabular-nums text-slate-900">{fmtN(get(sum))}</p>
          </div>
        ))}
      </div>

      {loading ? <PageLoader /> : (
        <div className={card}>
          <ProdFilters value={flt} onChange={setFlt} custOptions={custOptions} types={types} />
          {canDelete && (selected.size > 0 || role === "owner") && list.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-sm">
              {selected.size > 0 && <>
                <span className="font-medium text-slate-700">{selected.size} {t("selectedN")}</span>
                <button type="button" onClick={() => removeMany([...selected], "p_deleteManyTitle", "p_deleteManyMsg", false)} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"><Trash2 size={14} />{t("deleteSelected")} ({selected.size})</button>
                <button type="button" onClick={() => setSelected(new Set())} className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><X size={14} />{t("clearSel")}</button>
              </>}
              {role === "owner" && (
                <button type="button" onClick={() => removeMany(list.map((e) => e.id), "p_deleteAllTitle", "p_deleteAllMsg", true)} className="ms-auto flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"><Trash2 size={14} />{t("deleteAll")} ({list.length})</button>
              )}
            </div>
          )}
          {rowFiltered && list.length > 0 && <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">{t("p_filteredHint")}</p>}
          {list.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center text-slate-400"><ClipboardList size={36} /><p className="text-sm font-medium text-slate-500">{rowFiltered ? t("p_noMatch") : t("p_empty")}</p>{!rowFiltered && <p className="text-xs">{t("p_emptyHint")}</p>}</div>
          ) : (
            <>
              {/* phones: one card per day */}
              <ul className="divide-y divide-slate-100 sm:hidden">
                {rows.map(({ entry: e, shown }) => {
                  const s2 = summarize(stage, [shown]);
                  return (
                    <li key={e.id} onClick={() => setModal({ type: "form", entry: e })} className={`flex cursor-pointer items-center gap-3 px-4 py-3 active:bg-sky-50 ${selected.has(e.id) ? "bg-sky-50/60" : ""}`}>
                      {canDelete && <div className="shrink-0 pt-0.5" onClick={(ev) => ev.stopPropagation()}><input type="checkbox" className="h-5 w-5 cursor-pointer accent-sky-600" checked={selected.has(e.id)} onChange={() => toggleOne(e.id)} aria-label={t("selectedN")} /></div>}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-800">{dateText(e.date, lang)}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{t(st.stats[1][0])}: <b className="tabular-nums text-slate-800">{fmtN(st.stats[1][1](s2))}</b> · {t(st.stats[2][0])}: <b className="tabular-nums text-slate-800">{fmtN(st.stats[2][1](s2))}</b></p>
                      </div>
                      <div className="flex shrink-0 items-center" onClick={(ev) => ev.stopPropagation()}>
                        <button title={t("p_excelDay")} onClick={() => dayExcel(e)} className="rounded-lg p-2.5 text-slate-400 active:bg-slate-100"><FileSpreadsheet size={18} /></button>
                        <button title={t("p_pdfDay")} onClick={() => dayPdf(e)} className="rounded-lg p-2.5 text-slate-400 active:bg-slate-100"><FileText size={18} /></button>
                        {canDelete && <button title={t("delete")} onClick={() => remove(e)} className="rounded-lg p-2.5 text-slate-400 active:bg-red-50"><Trash2 size={18} /></button>}
                      </div>
                      <ChevronRight size={18} className="shrink-0 text-slate-300 rtl:rotate-180" />
                    </li>
                  );
                })}
              </ul>
              <div className="scroll-x hidden sm:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>{canDelete && <th className="w-10 px-3 py-2.5"><input type="checkbox" className="h-4 w-4 cursor-pointer accent-sky-600" checked={allTicked} onChange={toggleAll} title={t("p_selectList")} aria-label={t("p_selectList")} /></th>}<th className="px-4 py-2.5 text-start">{t("p_date")}</th><th className="px-2 py-2.5 text-end">{t("p_rows")}</th>
                    <th className="px-2 py-2.5 text-end">{t(st.stats[1][0])}</th><th className="px-2 py-2.5 text-end">{t(st.stats[2][0])}</th><th className="w-28 px-3 py-2.5" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(({ entry: e, shown }) => {
                    const s = summarize(stage, [shown]);
                    return (
                      <tr key={e.id} onClick={() => setModal({ type: "form", entry: e })} className={`cursor-pointer transition hover:bg-sky-50/40 ${selected.has(e.id) ? "bg-sky-50/60" : ""}`}>
                        {canDelete && <td className="w-10 px-3 py-3" onClick={(ev) => ev.stopPropagation()}><input type="checkbox" className="h-4 w-4 cursor-pointer accent-sky-600" checked={selected.has(e.id)} onChange={() => toggleOne(e.id)} aria-label={t("selectedN")} /></td>}
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{dateText(e.date, lang)}</td>
                        <td className="px-2 py-3 text-end tabular-nums text-slate-600">{shown.lines.length}</td>
                        <td className="px-2 py-3 text-end tabular-nums">{fmtN(st.stats[1][1](s))}</td>
                        <td className="px-2 py-3 text-end tabular-nums">{fmtN(st.stats[2][1](s))}</td>
                        <td className="px-3 py-2"><div className="flex justify-end gap-0.5" onClick={(ev) => ev.stopPropagation()}>
                          <button title={t("p_excelDay")} onClick={() => dayExcel(e)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-sky-600"><FileSpreadsheet size={17} /></button>
                          <button title={t("p_pdfDay")} onClick={() => dayPdf(e)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"><FileText size={17} /></button>
                          {canDelete && <button title={t("delete")} onClick={() => remove(e)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button>}
                        </div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* floating "new entry" button on phones / tablets */}
      <button onClick={() => openDay(todayIso())} aria-label={t("p_newEntry")} className="fixed bottom-20 end-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-white shadow-lg shadow-sky-600/30 transition active:scale-95 lg:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}><Plus size={26} /></button>

      {modal?.type === "form" && (
        <Modal size="max-w-6xl" title={`${t(`p_${modal.entry.stage}`)} · ${t("p_editEntry")}`} subtitle={modal.entry.date ? dateText(modal.entry.date, lang) : ""} onClose={close}>
          <ProductionForm key={modal.entry.id} entry={modal.entry} onSave={save} onCancel={close} onDate={onDate} suggest={suggestAll} />
        </Modal>
      )}
      {modal?.type === "export" && (
        <Modal size="max-w-xl" title={t("p_exportTitle")} onClose={close}>
          <ProductionExport entries={entries} customers={customers} initialStages={STAGE_KEYS} initialRange={range} onDone={close} />
        </Modal>
      )}
      {modal?.type === "import" && (
        <Modal size="max-w-5xl" title={t("p_importTitle")} onClose={close}>
          <ProductionImport entries={entries} customers={customers} onSaved={reload} onClose={close} />
        </Modal>
      )}
    </div>
  );
}
