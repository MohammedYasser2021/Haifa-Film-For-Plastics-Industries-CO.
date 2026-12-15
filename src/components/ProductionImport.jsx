import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileSpreadsheet, Upload, Save, Download } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";
import { STAGES, STAGE_KEYS, summarize, fmtN, fill } from "../lib/production";
import { readProductionFile, reviewEntries } from "../lib/productionExcel";
import { upsertEntries } from "../lib/productionApi";
import { downloadProductionSample } from "../lib/sampleFiles";

const BADGE = { ok: "bg-emerald-50 text-emerald-700", review: "bg-amber-50 text-amber-700", exists: "bg-slate-100 text-slate-600", error: "bg-red-50 text-red-700" };
const TONE = { sky: "bg-sky-50 text-sky-700", amber: "bg-amber-50 text-amber-700", emerald: "bg-emerald-50 text-emerald-700" };

// Import of the monthly sheets: read -> review (warnings, days already saved) -> save
export default function ProductionImport({ entries, customers, onSaved, onClose }) {
  const { t } = useI18n();
  const { success, error } = useFeedback();
  const [files, setFiles] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(null);
  const [replace, setReplace] = useState(false);
  const [sel, setSel] = useState(new Set());
  const input = useRef(null);

  const pickFiles = (list) => {
    setFiles(list); setRows(null);
    const y = list.map((f) => f.name.match(/20\d\d/)?.[0]).find(Boolean);       // a year in the file name wins
    if (y) setYear(+y);
  };

  const read = async () => {
    setBusy(true);
    try {
      const parsed = [];
      for (const f of files) { const r = await readProductionFile(f, { year: +year }); parsed.push(...r.entries); }
      if (!parsed.length) { error(t("p_noSheets")); setRows(null); }
      else setRows(reviewEntries(parsed, { existing: entries, customers }));
    } catch { error(t("p_readError")); setRows(null); }
    setBusy(false);
  };

  // default selection: everything importable (days already saved only when "replace" is on)
  useEffect(() => { if (rows) setSel(new Set(rows.filter((r) => r.status === "ok" || r.status === "review" || (replace && r.status === "exists")).map((r) => r.id))); }, [rows, replace]);
  const selectable = (r) => r.status === "ok" || r.status === "review" || (replace && r.status === "exists");
  const toggle = (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const stats = useMemo(() => (rows ? STAGE_KEYS.map((k) => ({ k, n: rows.filter((r) => r.entry.stage === k).length })).filter((x) => x.n) : []), [rows]);
  const chosen = rows ? rows.filter((r) => sel.has(r.id) && selectable(r)) : [];

  const save = async () => {
    setBusy(true);
    try {
      const n = await upsertEntries(chosen.map((r) => { const { issues, ...e } = r.entry; return e; }));
      success(`${t("p_savedN")}: ${n}`); await onSaved(); onClose();
    } catch { error(t("saveError")); }
    setBusy(false);
  };

  const msg = (i) => fill(t(`pi_${i.code}`), ...i.args);
  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4 sm:p-6">
        <p className="text-sm text-slate-500">{t("p_importIntro")}</p>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p>{t("p_sampleHint")}</p>
          <button type="button" onClick={() => downloadProductionSample().catch(() => error(t("exportError")))} className="mt-2 flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"><Download size={16} />{t("p_sample")}</button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><FileSpreadsheet size={16} />{t("p_pick")}</button>
          <input ref={input} type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => { pickFiles([...e.target.files]); e.target.value = ""; }} />
          <label className="text-sm text-slate-600"><span className="mb-1 block text-xs">{t("p_year")}</span>
            <input type="number" min="2000" max="2100" value={year} onChange={(e) => { setYear(e.target.value); setRows(null); }} className="w-28 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" /></label>
          <button type="button" disabled={!files.length || busy} onClick={read} className="flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{busy && !rows ? <Spinner size={16} /> : <Upload size={16} />}{t("p_read")}</button>
        </div>
        {files.length > 0 && <p className="text-sm text-slate-600">{files.map((f) => f.name).join(" · ")}</p>}

        {rows && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {stats.map(({ k, n }) => <span key={k} className={`rounded-full px-3 py-1 text-xs font-medium ${TONE[STAGES[k].tone]}`}>{t(`p_${k}`)}: {n} {t("p_found")}</span>)}
              <label className="ms-auto flex cursor-pointer items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />{t("p_replace")}</label>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="w-10 px-3 py-2"><input type="checkbox" checked={chosen.length > 0 && chosen.length === rows.filter(selectable).length} onChange={(e) => setSel(e.target.checked ? new Set(rows.filter(selectable).map((r) => r.id)) : new Set())} className="h-4 w-4 rounded border-slate-300" /></th>
                    <th className="px-2 py-2 text-start">{t("p_date")}</th><th className="px-2 py-2 text-start" />
                    <th className="px-2 py-2 text-end">{t("p_rows")}</th><th className="px-2 py-2 text-end">{t("p_outMeters")}</th><th className="px-3 py-2 text-start">{t("p_issues")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => {
                    const st = STAGES[r.entry.stage], s = summarize(r.entry.stage, [r.entry]), out = st.stats[2];
                    return (
                      <tr key={r.id} className={selectable(r) ? "" : "opacity-60"}>
                        <td className="px-3 py-2 align-top"><input type="checkbox" disabled={!selectable(r)} checked={sel.has(r.id) && selectable(r)} onChange={() => toggle(r.id)} className="h-4 w-4 rounded border-slate-300" /></td>
                        <td className="whitespace-nowrap px-2 py-2 align-top tabular-nums">{r.entry.date || "—"}</td>
                        <td className="px-2 py-2 align-top"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[st.tone]}`}>{t(`p_${st.key}`)}</span></td>
                        <td className="px-2 py-2 text-end align-top tabular-nums">{r.entry.lines.length}</td>
                        <td className="px-2 py-2 text-end align-top tabular-nums">{fmtN(out[1](s))}</td>
                        <td className="px-3 py-2 align-top">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.status]}`}>{t(`p_st_${r.status}`)}</span>
                          {r.issues.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-slate-500">{r.issues.slice(0, 6).map((i, n) => <li key={n} className={i.level === "error" ? "text-red-600" : ""}>• {msg(i)}</li>)}{r.issues.length > 6 && <li>… +{r.issues.length - 6}</li>}</ul>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {rows && (
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-6">
          <p className="text-sm text-slate-600">{chosen.length} / {rows.length}</p>
          <button type="button" disabled={!chosen.length || busy} onClick={save} className="flex items-center gap-2 rounded-xl bg-sky-600 px-6 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{busy ? <Spinner size={16} /> : <Save size={16} />}{t("p_saveSelected")} ({chosen.length})</button>
        </div>
      )}
    </>
  );
}
