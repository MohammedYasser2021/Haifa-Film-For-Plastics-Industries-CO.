import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Download, ExternalLink, FileSpreadsheet, FileText, Image as ImageIcon, Trash2, UploadCloud, Undo2, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { fetchFiles, uploadFile, fileUrl, setDone, removeFile, ACCEPT, MAX_MB } from "../lib/filesApi";
import { useFeedback } from "./Feedback";
import { PageLoader, Spinner } from "./Spinner";

const KINDS = ["delivery", "production", "other"];
const inp = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const isImg = (f) => (f.mime || "").startsWith("image/");
const isXls = (f) => /\.(xlsx?|csv)$/i.test(f.file_name);
const Icon = ({ f }) => isImg(f) ? <ImageIcon size={22} className="text-emerald-600" /> : isXls(f) ? <FileSpreadsheet size={22} className="text-green-600" /> : <FileText size={22} className="text-red-500" />;
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const when = (s) => new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const okType = (f) => /\.(pdf|xlsx?|csv|jpe?g|png|webp|heic|heif)$/i.test(f.name) || f.type.startsWith("image/");

export default function FilesPage({ onChanged }) {
  const { t } = useI18n();
  const { role, email, session } = useAuth();
  const { success, error, confirm } = useFeedback();
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState("new");
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("delivery");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef(null);
  const canManage = ["owner", "admin"].includes(role);

  const load = useCallback(async () => {
    try { setList(await fetchFiles()); } catch { error(t("loadError")); setList((l) => l || []); }
    onChanged?.();
  }, [t, error, onChanged]);
  useEffect(() => { load(); }, []); // eslint-disable-line

  const add = (files) => {
    const ok = [];
    for (const f of files) {
      if (!okType(f)) error(`${f.name}: ${t("fileBadType")}`);
      else if (f.size > MAX_MB * 1048576) error(`${f.name}: ${t("fileTooBig")} (${MAX_MB} MB)`);
      else ok.push(f);
    }
    setPicked((p) => [...p, ...ok]);
  };

  const send = async (e) => {
    e.preventDefault();
    if (!picked.length) return;
    setBusy(true);
    let n = 0;
    for (const f of picked) {
      try { await uploadFile(f, { note, kind, email }); n++; } catch (err) { error(`${f.name}: ${err.message || t("saveError")}`); }
    }
    setBusy(false);
    if (n) { success(`${t("uploadedN")}: ${n}`); setPicked([]); setNote(""); if (input.current) input.current.value = ""; setFilter("new"); await load(); }
  };

  const open = async (f, dl) => {
    const w = dl ? null : window.open("", "_blank");   // open the tab first so the pop-up blocker allows it
    try {
      const url = await fileUrl(f, dl);
      if (dl) { const a = document.createElement("a"); a.href = url; a.download = f.file_name; document.body.appendChild(a); a.click(); a.remove(); }
      else if (w) w.location.href = url;
    } catch { w?.close(); error(t("saveError")); }
  };
  const toggle = async (f) => { try { await setDone(f, f.status !== "done", email); await load(); } catch { error(t("saveError")); } };
  const del = async (f) => {
    if (!(await confirm({ title: t("deleteFileTitle"), message: f.file_name, confirmText: t("yesDelete"), danger: true }))) return;
    try { await removeFile(f); await load(); success(t("deletedOk")); } catch { error(t("onlyAdmin")); }
  };

  const shown = useMemo(() => (list || []).filter((f) => filter === "all" || f.status === filter), [list, filter]);
  const nNew = (list || []).filter((f) => f.status === "new").length;
  const tab = (k, label, n) => (
    <button key={k} onClick={() => setFilter(k)} className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${filter === k ? "bg-sky-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{label}{n != null && ` (${n})`}</button>
  );

  return (
    <div className="space-y-4">
      {/* ---------- upload box ---------- */}
      <form onSubmit={send} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); add([...e.dataTransfer.files]); }}
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${drag ? "border-sky-500 bg-sky-50" : "border-slate-300 hover:border-sky-400 hover:bg-slate-50"}`}>
          <UploadCloud size={34} className="text-sky-600" />
          <p className="text-sm font-medium text-slate-700">{t("dropHere")}</p>
          <p className="text-xs text-slate-400">PDF · Excel · {t("images")} — max {MAX_MB} MB</p>
          <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} />
        </div>
        {picked.length > 0 && (
          <ul className="space-y-1.5">
            {picked.map((f, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                <Icon f={{ mime: f.type, file_name: f.name }} /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-xs text-slate-400">{size(f.size)}</span>
                <button type="button" onClick={() => setPicked((p) => p.filter((_, j) => j !== i))} className="rounded p-1 text-slate-400 hover:bg-slate-200"><X size={16} /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("fileNotePh")} className={inp} />
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inp}>{KINDS.map((k) => <option key={k} value={k}>{t("kind_" + k)}</option>)}</select>
        </div>
        <div className="flex justify-end">
          <button disabled={busy || !picked.length} className="flex min-w-[8rem] items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">
            {busy ? <Spinner size={18} /> : <><UploadCloud size={16} />{t("upload")}</>}
          </button>
        </div>
      </form>

      {/* ---------- list ---------- */}
      <div className="flex flex-wrap gap-2">{tab("new", t("statusNew"), nNew)}{tab("done", t("statusDone"))}{tab("all", t("all"))}</div>
      {list === null ? <PageLoader /> : shown.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">{t("noFiles")}</p> : (
        <ul className="space-y-2.5">
          {shown.map((f) => (
            <li key={f.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 shrink-0"><Icon f={f} /></div>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-slate-900">{f.file_name}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 py-0.5 pe-2.5 ps-0.5 font-medium text-sky-800 ring-1 ring-sky-100" title={t("uploadedBy")}>
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold uppercase text-white">{(f.uploaded_by_name || "?")[0]}</span>
                      {t("uploadedBy")} <span className="font-semibold capitalize">{f.uploaded_by_name || "—"}</span>
                    </span>
                    <span>{when(f.created_at)}</span><span>·</span><span>{size(f.size || 0)}</span><span>·</span><span className="rounded bg-slate-100 px-1.5 py-0.5">{t("kind_" + f.kind)}</span>
                  </div>
                  {f.note && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-amber-50 px-3 py-2 text-sm text-slate-700">{f.note}</p>}
                  {f.status === "done" && <p className="mt-1.5 text-xs text-emerald-600">✓ {t("statusDone")} {f.done_by_name ? `· ${f.done_by_name}` : ""} {f.done_at ? `· ${when(f.done_at)}` : ""}</p>}
                </div>
                <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${f.status === "done" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{t(f.status === "done" ? "statusDone" : "statusNew")}</span>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                {(isImg(f) || /\.pdf$/i.test(f.file_name)) && <button onClick={() => open(f, false)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><ExternalLink size={14} />{t("open")}</button>}
                <button onClick={() => open(f, true)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"><Download size={14} />{t("download")}</button>
                {canManage && <button onClick={() => toggle(f)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${f.status === "done" ? "border border-slate-200 text-slate-600 hover:bg-slate-50" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}>{f.status === "done" ? <><Undo2 size={14} />{t("reopen")}</> : <><CheckCircle2 size={14} />{t("markDone")}</>}</button>}
                {(canManage || f.uploaded_by === session?.user?.id) && <button onClick={() => del(f)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={t("delete")}><Trash2 size={16} /></button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
