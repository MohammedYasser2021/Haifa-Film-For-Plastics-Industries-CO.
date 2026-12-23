import React, { useEffect, useState } from "react";
import { Camera, ExternalLink, X } from "lucide-react";
import { scanBlobUrl, uploadScan } from "../lib/filesApi";
import { splitScan, joinScan } from "../lib/scan";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";

// The photo / PDF of the delivery note, beside the data.
export default function ScanPane({ path, onChange, readOnly = false, bare = false }) {
  const { t } = useI18n();
  const { error } = useFeedback();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const { path: file, page } = splitScan(path);
  const isPdf = /\.pdf$/i.test(file);
  useEffect(() => {
    let live = true;
    setUrl("");
    if (file) scanBlobUrl(file).then((u) => live && setUrl(u)).catch(() => live && error(t("scanError")));
    return () => { live = false; };
  }, [file]);
  const src = url && isPdf ? `${url}#page=${page || 1}&navpanes=0&view=FitH` : url;
  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true);
    try { onChange(await uploadScan(f)); } catch { error(t("scanError")); }
    setBusy(false);
  };
  if (bare) {
    if (!url) return <div className="flex h-full items-center justify-center"><Spinner size={28} /></div>;
    return isPdf ? <iframe key={src} title={t("scanTitle")} src={src} className="h-full w-full bg-white" /> : <img src={url} alt={t("scanTitle")} className="w-full" />;
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <b className="text-sm text-slate-700">{t("scanTitle")}</b>
        {!readOnly && <label className="ms-auto flex cursor-pointer items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-white">{busy ? <Spinner size={14} /> : <Camera size={14} />}{t(path ? "scanChange" : "scanAdd")}<input type="file" accept="image/*,.pdf" className="hidden" disabled={busy} onChange={pick} /></label>}
        {!readOnly && path && <button type="button" title={t("delete")} onClick={() => onChange("")} className="rounded-lg border border-slate-200 p-1.5 text-slate-500"><X size={14} /></button>}
      </div>
      {file && isPdf && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {!readOnly && <label className="flex items-center gap-1">{t("scanPage")}<input type="number" min="1" value={page} onChange={(e) => onChange(joinScan(file, e.target.value))} className="w-16 rounded-md border border-slate-200 px-2 py-1" /></label>}
          {readOnly && page && <span>{t("scanPage")}: <b>{page}</b></span>}
          {src && <a href={src} target="_blank" rel="noreferrer" className="ms-auto flex items-center gap-1 font-medium text-sky-700"><ExternalLink size={13} />{t("scanOpen")}</a>}
        </div>
      )}
      {url && (isPdf
        ? <iframe key={src} title={t("scanTitle")} src={src} className="min-h-[50vh] w-full flex-1 rounded-lg border border-slate-200 bg-white" />
        : <a href={url} target="_blank" rel="noreferrer" className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200"><img src={url} alt={t("scanTitle")} className="w-full" /></a>)}
    </div>
  );
}
