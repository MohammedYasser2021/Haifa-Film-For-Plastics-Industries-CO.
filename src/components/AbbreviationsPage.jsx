import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Pencil, Trash2, Printer, FileText, FileSpreadsheet, AlertTriangle, Inbox } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import Modal from "./Modal";
import { PageLoader, Spinner } from "./Spinner";
import { SECTIONS } from "../data/abbreviationsData";
import { fetchAbbreviations, saveAbbreviation, deleteAbbreviation } from "../lib/abbreviationsApi";
import { printAbbreviations, pdfAbbreviations, excelAbbreviations } from "../lib/exportAbbreviations";

const TONE = { deliveries: "bg-sky-500", blowing: "bg-emerald-500", printing: "bg-violet-500", coating: "bg-amber-500" };
const inp = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";

export default function AbbreviationsPage({ role }) {
  const { t, lang } = useI18n();
  const { success, error, confirm } = useFeedback();
  const canEdit = ["owner", "admin", "editor"].includes(role);
  const [rows, setRows] = useState([]);
  const [local, setLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("all");
  const [scope, setScope] = useState("all");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);   // {id?, section, zh, en, note}
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState("");
  const secName = (k) => t(`ab_${k}`);

  const load = useCallback(async () => {
    try { const r = await fetchAbbreviations(); setRows(r.rows); setLocal(r.local); }
    catch { error(t("loadError")); }
    setLoading(false);
  }, [t, error]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setScope(tab), [tab]);

  const counts = useMemo(() => { const o = { all: rows.length }; rows.forEach((r) => { o[r.section] = (o[r.section] || 0) + 1; }); return o; }, [rows]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (tab === "all" || r.section === tab) && (!s || [r.zh, r.en, r.note, secName(r.section)].some((x) => String(x).toLowerCase().includes(s))));
  }, [rows, tab, q, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => (tab === "all" ? SECTIONS : [tab]).map((k) => ({ key: k, rows: shown.filter((r) => r.section === k) })).filter((g) => g.rows.length), [shown, tab]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.zh.trim() || !form.en.trim()) return error(t("ab_required"));
    setBusy(true);
    try { await saveAbbreviation(form, local); await load(); setForm(null); success(t("ab_saved")); }
    catch (e2) { error(e2.message === "EXISTS" ? t("ab_exists") : t("saveError")); }
    setBusy(false);
  };
  const remove = async (r) => {
    const ok = await confirm({ title: t("ab_deleteTitle"), message: `${r.zh}  →  ${r.en}`, confirmText: t("yesDelete"), danger: true });
    if (!ok) return;
    try { await deleteAbbreviation(r.id, local); await load(); success(t("ab_deleted")); } catch { error(t("saveError")); }
  };

  // ---- export / print: one section or all sections (the search box does not limit it) ----
  const exportData = () => {
    const keys = scope === "all" ? SECTIONS : [scope];
    const g = keys.map((k) => ({ key: k, title: secName(k), rows: rows.filter((r) => r.section === k) })).filter((x) => x.rows.length);
    const head = { zh: t("ab_chinese"), en: t("ab_english"), note: t("ab_note") };
    const title = scope === "all" ? t("ab_title") : `${t("ab_title")} - ${secName(scope)}`;
    return { g, head, title, stamp: `${t("ab_generated")}: ${new Date().toISOString().slice(0, 10)}`, file: `abbreviations-${scope}-${new Date().toISOString().slice(0, 10)}` };
  };
  const run = (kind) => async () => {
    const { g, head, title, stamp, file } = exportData();
    if (!g.length) return error(t("ab_none"));
    setExporting(kind);
    try {
      if (kind === "print") printAbbreviations(g, head, title, stamp);
      else if (kind === "pdf") { await pdfAbbreviations(g, head, title, stamp, `${file}.pdf`); success(t("downloaded")); }
      else { await excelAbbreviations(g, head, `${file}.xlsx`); success(t("downloaded")); }
    } catch { error(t("exportError")); }
    setExporting("");
  };

  const chip = (k, label) => (
    <button key={k} onClick={() => setTab(k)} className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 transition ${tab === k ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
      {k !== "all" && <span className={`h-2 w-2 rounded-full ${TONE[k]}`} />}{label} <span className="opacity-60">{counts[k] || 0}</span>
    </button>
  );
  const actBtn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";

  if (loading) return <PageLoader />;
  return (
    <div className="space-y-4">
      {local && <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><AlertTriangle size={16} className="mt-0.5 shrink-0" /><span>{t("ab_localOnly")}</span></div>}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-64">
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ab_search")} className="w-full rounded-lg border border-slate-200 py-2 pe-3 ps-9 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" />
          </div>
          {canEdit && <button onClick={() => setForm({ section: SECTIONS.includes(tab) ? tab : "deliveries", zh: "", en: "", note: "" })} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 sm:w-auto"><Plus size={16} />{t("ab_add")}</button>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{chip("all", t("ab_all"))}{SECTIONS.map((k) => chip(k, secName(k)))}</div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <label className="flex items-center gap-2 text-xs text-slate-500">{t("ab_scope")}
            <select value={scope} onChange={(e) => setScope(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-sky-500">
              <option value="all">{t("ab_all")}</option>
              {SECTIONS.map((k) => <option key={k} value={k}>{secName(k)}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button disabled={!!exporting} onClick={run("print")} className={actBtn}><Printer size={14} />{t("ab_print")}</button>
            <button disabled={!!exporting} onClick={run("pdf")} className={actBtn}>{exporting === "pdf" ? <Spinner size={14} /> : <FileText size={14} className="text-rose-600" />}{t("ab_pdf")}</button>
            <button disabled={!!exporting} onClick={run("excel")} className={actBtn}>{exporting === "excel" ? <Spinner size={14} /> : <FileSpreadsheet size={14} className="text-emerald-700" />}{t("ab_excel")}</button>
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">{t("ab_count").replace("{0}", String(shown.length))}</p>

      {groups.length === 0 && <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 p-12 text-slate-400"><Inbox size={36} /><p className="text-sm">{t("ab_none")}</p></div>}

      {groups.map((g) => (
        <section key={g.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h2 className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 text-sm font-bold text-slate-800"><span className={`h-2.5 w-2.5 rounded-full ${TONE[g.key]}`} />{secName(g.key)} <span className="text-xs font-medium text-slate-400">{g.rows.length}</span></h2>

          {/* tablet / desktop */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500"><tr>
                <th className="w-[28%] px-4 py-2.5 text-start font-semibold">{t("ab_chinese")}</th>
                <th className="w-[30%] px-4 py-2.5 text-start font-semibold">{t("ab_english")}</th>
                <th className="px-4 py-2.5 text-start font-semibold">{t("ab_note")}</th>
                {canEdit && <th className="w-24 px-3 py-2.5 text-start font-semibold">{t("ab_actions")}</th>}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {g.rows.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900" dir="auto">{r.zh}</td>
                    <td className="px-4 py-2.5 font-bold text-sky-800" dir="auto">{r.en}</td>
                    <td className="px-4 py-2.5 text-slate-500" dir="auto">{r.note || "—"}</td>
                    {canEdit && <td className="whitespace-nowrap px-2 py-1.5">
                      <button title={t("edit")} aria-label={t("edit")} onClick={() => setForm({ ...r })} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"><Pencil size={16} /></button>
                      <button title={t("delete")} aria-label={t("delete")} onClick={() => remove(r)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* phones */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {g.rows.map((r) => (
              <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base font-semibold text-slate-900" dir="auto">{r.zh}</p>
                  <p className="mt-0.5 break-words text-sm font-bold text-sky-800" dir="auto">{r.en}</p>
                  {r.note && <p className="mt-1 break-words text-xs text-slate-500" dir="auto">{r.note}</p>}
                </div>
                {canEdit && <div className="flex shrink-0 items-center">
                  <button aria-label={t("edit")} onClick={() => setForm({ ...r })} className="rounded-lg p-2.5 text-slate-500 active:bg-amber-50"><Pencil size={18} /></button>
                  <button aria-label={t("delete")} onClick={() => remove(r)} className="rounded-lg p-2.5 text-slate-400 active:bg-red-50"><Trash2 size={18} /></button>
                </div>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {form && (
        <Modal size="max-w-lg" title={form.id ? t("ab_edit") : t("ab_add")} onClose={() => setForm(null)}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
              <label className="block text-xs font-medium text-slate-500">{t("ab_section")}
                <select className={inp} value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })}>{SECTIONS.map((k) => <option key={k} value={k}>{secName(k)}</option>)}</select>
              </label>
              <label className="block text-xs font-medium text-slate-500">{t("ab_chinese")}<input autoFocus required className={inp} value={form.zh} placeholder={t("ab_chinesePh")} onChange={(e) => setForm({ ...form, zh: e.target.value })} /></label>
              <label className="block text-xs font-medium text-slate-500">{t("ab_english")}<input required className={inp} value={form.en} placeholder={t("ab_englishPh")} onChange={(e) => setForm({ ...form, en: e.target.value })} /></label>
              <label className="block text-xs font-medium text-slate-500">{t("ab_note")}<textarea rows={2} className={inp} value={form.note} placeholder={t("ab_noteHint")} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-6">
              <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
              <button disabled={busy} className="flex min-w-[5.5rem] items-center justify-center rounded-lg bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60">{busy ? <Spinner size={18} /> : t("save")}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
