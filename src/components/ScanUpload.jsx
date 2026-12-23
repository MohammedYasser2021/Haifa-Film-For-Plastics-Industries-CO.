import React, { useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import { Spinner } from "./Spinner";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { uploadScan, pdfPageCount, MAX_MB } from "../lib/filesApi";

// Picker of the scanned PDFs, shared by Import and Review old.  scans = [{ name, path, pages }]
export default function ScanUpload({ scans, setScans, busy, setBusy }) {
  const { t } = useI18n();
  const { error } = useFeedback();
  const input = useRef(null);
  const add = async (list) => {
    setBusy(true);
    for (const f of list) {
      if (f.size > MAX_MB * 1024 * 1024) { error(`${f.name}: ${t("scanTooBig")}`); continue; }
      try {
        const path = await uploadScan(f);
        const pages = await pdfPageCount(f).catch(() => 0);
        setScans((p) => [...p, { name: f.name, path, pages }]);
      } catch { error(`${f.name}: ${t("scanUploadFail")}`); }
    }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{busy ? <Spinner size={16} /> : <FileText size={16} />}{t("scanPickPdf")}</button>
      <input ref={input} type="file" multiple accept=".pdf" className="hidden" onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} />
      {scans.map((s) => <span key={s.path} className="flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">{s.name}<button type="button" title={t("delete")} onClick={() => setScans((p) => p.filter((x) => x.path !== s.path))}><X size={12} /></button></span>)}
      {!scans.length && <span className="text-xs text-slate-400">{t("scanPickHint")}</span>}
    </div>
  );
}
