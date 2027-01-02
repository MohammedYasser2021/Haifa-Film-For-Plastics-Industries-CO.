import React, { useRef, useState } from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";
import ImportReview from "./ImportReview";
import ScanUpload from "./ScanUpload";
import { Step, bigButton } from "./CheckKit";
import { readOrganizedFile, buildExcelRows } from "../lib/importExcel";
import { downloadDeliverySample } from "../lib/sampleFiles";

// Import of the organized monthly sheets (one file per month, sheet "Deliveries") into the deliveries of the system.
export default function ImportPage({ list, customers, onSaved }) {
  const { t, lang } = useI18n();
  const { error } = useFeedback();
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [built, setBuilt] = useState(null);
  const [key, setKey] = useState(0);
  const input = useRef(null);
  const [scans, setScans] = useState([]);       // the scanned PDFs: { name, path }
  const [uploading, setUploading] = useState(false);

  // read as soon as the files are chosen: no extra button
  const read = async (files) => {
    setFiles(files);
    setBuilt(null);
    setBusy(true);
    try {
      const records = (await Promise.all(files.map(async (f) => (await readOrganizedFile(f)).map((r) => ({ ...r, ref: `${f.name.replace(/\.xlsx$/i, "")}·${r.ref}` }))))).flat();
      setBuilt(buildExcelRows(records, { customers, existing: list, source: files.map((f) => f.name).join(", ") }));
      setKey((k) => k + 1);
    } catch (e) { error(String(e.message || "").startsWith("NO_") ? t("excelBadFile") : t("importOpenError")); }
    setBusy(false);
  };

  const T = lang === "ar" ? ["1. اختار ملفات الإكسل", "2. ارفع الـ PDF الممسوح", "3. راجع واحفظ"] : lang === "zh" ? ["1. 选择 Excel 文件", "2. 上传扫描 PDF", "3. 核对并保存"] : ["1. Choose the Excel files", "2. Upload the scanned PDF", "3. Check and save"];
  return (
    <div className="space-y-4 text-slate-900">
      <Step title={T[0]}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className={bigButton}>{busy ? <Spinner size={18} /> : <FileSpreadsheet size={20} />}{t("excelPick")}</button>
          <input ref={input} type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) read(f); }} />
          {files.map((f) => <span key={f.name} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">{f.name}</span>)}
          <button type="button" title={t("sampleHint")} onClick={() => downloadDeliverySample().catch(() => error(t("exportError")))} className="ms-auto flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"><Download size={14} />{t("sampleFile")}</button>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t("excelIntro")}</p>
      </Step>
      <Step title={T[1]}><ScanUpload scans={scans} setScans={setScans} busy={uploading} setBusy={setUploading} /></Step>
      {built && <ImportReview key={key} step={T[2]} built={built} scans={scans} uploading={uploading} customers={customers} onSaved={onSaved} />}
    </div>
  );
}
