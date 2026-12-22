import React, { useEffect, useState } from "react";
import { Camera, X } from "lucide-react";
import { fileUrl, uploadScan } from "../lib/filesApi";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";

// The photo / PDF of the delivery note, beside the data.
export default function ScanPane({ path, onChange, readOnly = false }) {
  const { t } = useI18n();
  const { error } = useFeedback();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setUrl("");
    if (path) fileUrl({ storage_path: path }).then(setUrl).catch(() => error(t("scanError")));
  }, [path]);
  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try { onChange(await uploadScan(f)); } catch { error(t("scanError")); }
    setBusy(false);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <b className="text-sm text-slate-700">{t("scanTitle")}</b>
        {!readOnly && <label className="ms-auto flex cursor-pointer items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-white">{busy ? <Spinner size={14} /> : <Camera size={14} />}{t(path ? "scanChange" : "scanAdd")}<input type="file" accept="image/*,.pdf" className="hidden" disabled={busy} onChange={pick} /></label>}
        {!readOnly && path && <button type="button" title={t("delete")} onClick={() => onChange("")} className="rounded-lg border border-slate-200 p-1.5 text-slate-500"><X size={14} /></button>}
      </div>
      {url && (/\.pdf$/i.test(path)
        ? <iframe title={t("scanTitle")} src={url} className="min-h-[50vh] w-full flex-1 rounded-lg border border-slate-200 bg-white" />
        : <a href={url} target="_blank" rel="noreferrer" className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200"><img src={url} alt={t("scanTitle")} className="w-full" /></a>)}
    </div>
  );
}
