import React, { useMemo, useState } from "react";
import { Download, Check, FileText } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";
import ProdRange from "./ProdRange";
import { STAGES, STAGE_KEYS, fill } from "../lib/production";
import { pickEntries, exportProduction } from "../lib/productionExcel";
import { exportProductionPdf } from "../lib/productionPdf";

const TONE = { sky: "border-sky-500 bg-sky-50 text-sky-700", amber: "border-amber-500 bg-amber-50 text-amber-700", emerald: "border-emerald-500 bg-emerald-50 text-emerald-700" };

// Choose any of the 3 sheets (together or alone) + any period -> one Excel file with a sheet per stage
export default function ProductionExport({ entries, customers = [], initialStages, initialRange, onDone }) {
  const { t, lang } = useI18n();
  const { success, error } = useFeedback();
  const [stages, setStages] = useState(initialStages);
  const [range, setRange] = useState(initialRange);
  const [summary, setSummary] = useState(false);
  const [repeatDate, setRepeatDate] = useState(false);
  const [headerLang, setHeaderLang] = useState(lang === "zh" ? "zh" : "en");   // the file follows the language of the screen (can be changed here)
  const [busy, setBusy] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);

  const picked = useMemo(() => pickEntries(entries, { stages, from: range.from, to: range.to }), [entries, stages, range]);
  const days = new Set(picked.map((e) => e.date)).size;
  const rows = picked.reduce((s, e) => s + Math.max(e.lines.length, 1), 0);
  const toggle = (k) => setStages((p) => (p.includes(k) ? (p.length > 1 ? p.filter((x) => x !== k) : p) : [...p, k]));

  const go = async () => {
    setBusy(true);
    try { await exportProduction({ entries, stages, from: range.from, to: range.to, repeatDate, summary, headerLang, customers }); success(t("downloaded")); onDone(); }
    catch { error(t("exportError")); }
    setBusy(false);
  };
  const goPdf = async () => {
    setBusyPdf(true);
    try { await exportProductionPdf({ entries, stages, from: range.from, to: range.to, repeatDate, summary, headerLang, customers }); success(t("downloaded")); onDone(); }
    catch { error(t("exportError")); }
    setBusyPdf(false);
  };
  const check = "flex cursor-pointer items-center gap-2 text-sm text-slate-700";

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-auto p-4 sm:p-6">
      <section>
        <p className="mb-2 text-sm font-semibold text-slate-800">{t("p_exportWhat")}</p>
        <div className="grid grid-cols-3 gap-2">
          {STAGE_KEYS.map((k) => {
            const on = stages.includes(k);
            return (
              <button key={k} type="button" onClick={() => toggle(k)} className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-3 text-sm font-medium transition ${on ? TONE[STAGES[k].tone] : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                {on && <Check size={16} />}{t(`p_${k}`)}
              </button>
            );
          })}
        </div>
      </section>

      <section><p className="mb-2 text-sm font-semibold text-slate-800">{t("p_exportPeriod")}</p><ProdRange value={range} onChange={setRange} /></section>

      <section className="space-y-2.5">
        <label className={check}><input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />{t("p_optSummary")}</label>
        <label className={check}><input type="checkbox" checked={repeatDate} onChange={(e) => setRepeatDate(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />{t("p_optRepeat")}</label>
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">{t("p_headers")}
          <select value={headerLang} onChange={(e) => setHeaderLang(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-sky-500">
            <option value="zh">{t("p_hZh")}</option><option value="en">{t("p_hEn")}</option><option value="both">{t("p_hBoth")}</option>
          </select>
        </label>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-sm text-slate-600">{picked.length ? fill(t("p_exportCount"), days, rows) : t("p_exportNone")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={!picked.length || busy || busyPdf} onClick={goPdf} className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-5 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50">{busyPdf ? <Spinner size={16} /> : <FileText size={16} />}{t("p_downloadPdf")}</button>
          <button type="button" disabled={!picked.length || busy || busyPdf} onClick={go} className="flex items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{busy ? <Spinner size={16} /> : <Download size={16} />}{t("p_download")}</button>
        </div>
      </div>
    </div>
  );
}
