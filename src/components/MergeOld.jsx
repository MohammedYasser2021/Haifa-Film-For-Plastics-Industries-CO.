import React, { useState } from "react";
import { Plus, Trash2, Undo2, Tag } from "lucide-react";
import ScanPane from "./ScanPane";
import Modal from "./Modal";
import CustomerPicker from "./CustomerPicker";
import { Spinner } from "./Spinner";
import { useFeedback } from "./Feedback";
import { useI18n } from "../lib/i18n";
import { value } from "../lib/compare";
import { COLORS, CURRENCIES, VISCOSITY_OPTIONS, logoBase, logoBrand, totals, isAdhesive } from "../lib/utils";
import { FIELDS, startMerge, setField, fileValue, canTake, takeField, takeColumn, bulkLines, takeBrands, brandLines, addLine, removeLine, restoreLine, isValid, mergedDelivery } from "../lib/merge";

const HEAD = { size: "cmpSize", qty: "qty", gw: "cmpGw", nw: "cmpNw", color: "cmpColor", logo: "cmpLogo", viscosity: "cmpVisc", thickness: "cmpThick", price: "cmpPrice" };
const INFO = ["date", "buyer", "orderNo", "currency", "notes", "receiver"];
// only theme colours (bg-white, text-slate-*...): index.css re-maps them in dark mode, fixed hex colours would become unreadable
const input = "h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-center text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30";
const take = "block w-full rounded-md bg-[#fcd34d] px-2 py-1.5 font-semibold text-[#451a03] hover:bg-[#f59e0b]";
// One card per line: the inputs are the saved delivery, under each one the value of the file (yellow = different, click to take it).
export default function MergeOld({ saved, file, customers = [], onSave, onClose }) {
  const { t, o } = useI18n();
  const { confirm } = useFeedback();
  const [m, setM] = useState(() => startMerge(saved, file));
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [dirty, setDirty] = useState(false);
  const change = (fn) => { setM(fn); setDirty(true); setBad(false); };
  const adh = isAdhesive(saved), fields = FIELDS(adh), head = m.head;
  const sumOf = (d) => { const s = totals(d); return `${t("qty")}: ${s.qty} · ${adh ? `${Math.round(s.nw * 100) / 100} kg` : `${Math.round(s.sqm * 100) / 100} m²`}`; };
  const rowsNow = m.lines.filter((l) => l.old && !l.removed).map((l) => l.old);
  const brands = brandLines(m, file).length;
  const diffs = fields.reduce((n, f) => n + bulkLines(m, file, f).length, 0);
  const takeAll = () => change((p) => fields.reduce((x, f) => takeColumn(x, file, f), p));
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const lineDiffs = (l) => fields.filter((f) => !l.removed && canTake(file, l, f)).length;

  const close = async () => {
    if (busy) return;
    if (!dirty || (await confirm({ title: t("mrgDiscard"), message: t("mrgDiscardAsk"), confirmText: t("mrgDiscard"), hint: false }))) onClose();
  };
  const save = async () => {
    if (!isValid(m)) return setBad(true);
    setBusy(true);
    try { await onSave(mergedDelivery(m, saved, file)); } finally { setBusy(false); }
  };

  // ---- header of the delivery (date, buyer, order no. ...) ----
  const fileInfo = (k) => String(file[k] ?? "").trim();
  const infoDiffers = (k) => !!fileInfo(k) && fileInfo(k) !== String(head[k] ?? "").trim();
  const setInfo = (patch) => change((p) => ({ ...p, head: { ...p.head, ...patch } }));
  const takeInfo = (k) => setInfo(k === "buyer" ? { buyer: file.buyer, customerId: file.customerId } : { [k]: file[k] });
  const infoInput = (k) => {
    if (k === "buyer") return <CustomerPicker customers={customers} buyer={head.buyer} customerId={head.customerId} onChange={setInfo} inputClass={`${input} !text-start`} />;
    if (k === "currency") return <select className={input} value={head.currency} onChange={(e) => setInfo({ currency: e.target.value })}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select>;
    if (k === "notes") return <textarea rows={2} className={`${input} !h-auto !text-start`} value={head.notes || ""} onChange={(e) => setInfo({ notes: e.target.value })} />;
    return <input type={k === "date" ? "date" : "text"} className={`${input} !text-start`} value={head[k] || ""} onChange={(e) => setInfo({ [k]: e.target.value })} />;
  };

  // ---- one editable cell of the saved delivery ----
  const edit = (l, f) => {
    const i = l.old, set = (k, v) => change((p) => setField(p, l.key, k, v));
    const num = (k) => <input type="number" min="0" step="any" aria-label={t(HEAD[f])} className={input} value={i[k] ?? ""} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => set(k, e.target.value)} />;
    if (f === "size") return <div className="flex items-center gap-1">{num("width")}<span>×</span>{num("length")}</div>;
    if (f === "color") return <select className={input} value={i.color || ""} onChange={(e) => set("color", e.target.value)}>{[...new Set([i.color || "", ...COLORS])].map((x) => <option key={x} value={x}>{x ? o(x) : "—"}</option>)}</select>;
    if (f === "viscosity") return <select className={input} value={i.viscosity || ""} onChange={(e) => set("viscosity", e.target.value)}>{VISCOSITY_OPTIONS.map((x) => <option key={x} value={x}>{x ? o(x) : "—"}</option>)}</select>;
    if (f === "logo") {
      const on = logoBase(i.logo) === "Logo";
      return <div className="flex items-center gap-1">
        <input type="checkbox" title={o("Logo")} aria-label={o("Logo")} checked={on} onChange={(e) => set("logo", e.target.checked ? "Logo" : "No Logo")} />
        {/* not logoBrand() for the value: it would swallow the space while typing "Cladding PRO" */}
        <input className={input} aria-label={t("brandTitle")} placeholder={on ? t("brandTitle") : o("No Logo")} maxLength={40}
          value={String(i.logo || "").startsWith("Logo:") ? i.logo.slice(5) : logoBrand(i.logo)} onChange={(e) => set("logo", e.target.value ? `Logo:${e.target.value}` : "Logo")} />
      </div>;
    }
    return num(f);
  };

  const btn = "flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40";
  const ghost = `${btn} border border-slate-200 text-slate-600 hover:bg-slate-100`;
  const infoShown = INFO.filter((k) => showInfo || infoDiffers(k));
  const shown = m.lines.filter((l) => !onlyDiff || !l.old || lineDiffs(l));

  return (
    <Modal size="max-w-5xl" title={t("mrgTitle")} subtitle={`${saved.date} · ${saved.orderNo || "—"}`} onClose={close}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2">
        <button type="button" disabled={!diffs} onClick={takeAll} className={`${btn} bg-[#fcd34d] text-[#451a03]`}>{t("mrgAll")} ({diffs})</button>
        <button type="button" disabled={!brands} onClick={() => change((p) => takeBrands(p, file))} className={`${btn} bg-sky-600 text-white`}><Tag size={14} />{t("mrgBrands")} ({brands})</button>
        <button type="button" disabled={!dirty} onClick={() => { setM(startMerge(saved, file)); setDirty(false); setBad(false); }} className={ghost}><Undo2 size={14} />{t("mrgReset")}</button>
        <label className="ms-auto flex items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />{t("cmpOnlyDiff")}</label>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4 text-slate-900">
        <p className="text-sm text-slate-500">{t("mrgHint")}</p>
        {saved.scanPath && <details className="rounded-xl border border-slate-200 bg-white p-2"><summary className="cursor-pointer text-sm font-semibold text-sky-600">{t("scanTitle")}</summary><div className="h-[50vh]"><ScanPane path={saved.scanPath} readOnly /></div></details>}
        {shown.map((l) => {
          const k = m.lines.indexOf(l), n = l.old ? lineDiffs(l) : 0;
          return (
            <section key={l.key} className={`rounded-xl border border-slate-200 p-3 ${l.removed ? "bg-red-50" : "bg-white"}`}>
              <div className="mb-2 flex items-center gap-2">
                <b className="text-sm">{t("item")} {k + 1}</b>
                {n > 0 && <span className="rounded-full bg-[#fcd34d] px-2 py-0.5 text-xs font-semibold text-[#451a03]">{t("cmpDiff")}: {n}</span>}
                {l.old && <button type="button" onClick={() => change((p) => (l.removed ? restoreLine : removeLine)(p, l.key))} className={`ms-auto ${ghost} !py-1 !text-xs`}>{l.removed ? <><Undo2 size={13} />{t("mrgRestore")}</> : <><Trash2 size={13} />{t("mrgRemove")}</>}</button>}
              </div>
              {!l.old ? <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                  <span>{t("mrgFile")}: {fields.map((f) => fileValue(file, l.file, f).replace(/^Logo:/, "")).filter(Boolean).join(" | ")}</span>
                  <button type="button" onClick={() => change((p) => addLine(p, file, l.key))} className={`${btn} bg-sky-600 text-white`}><Plus size={14} />{t("mrgAdd")}</button>
                </div>
                : l.removed ? <p className="text-sm text-slate-500 line-through">{fields.map((f) => value(l.old, f).replace(/^Logo:/, "")).filter(Boolean).join(" | ")}</p>
                : <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {fields.map((f) => {
                    const v = fileValue(file, l.file, f).replace(/^Logo:/, "");
                    return (
                      <div key={f} className="min-w-0">
                        <span className="mb-1 block text-xs font-medium text-slate-500">{t(HEAD[f])}</span>
                        {edit(l, f)}
                        {canTake(file, l, f)
                          ? <button type="button" title={t("mrgTake")} onClick={() => change((p) => takeField(p, file, l.key, f))} className={`${take} mt-1 truncate text-sm`}>↑ {v}</button>
                          : <span className="mt-1 block truncate py-1.5 text-center text-xs text-slate-400">{l.file ? `${t("mrgFile")}: ${v || "—"}` : t("cmpOnlySaved")}</span>}
                      </div>
                    );
                  })}
                </div>}
            </section>
          );
        })}

        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <button type="button" onClick={() => setShowInfo((v) => !v)} className="text-sm font-semibold text-sky-600">{showInfo ? "▾" : "▸"} {t("mrgInfo")}</button>
          {infoShown.length > 0 && <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {infoShown.map((k) => (
              <div key={k} className="min-w-0">
                <span className="mb-1 block text-xs font-medium text-slate-500">{t(k)}</span>
                {infoInput(k)}
                {infoDiffers(k)
                  ? <button type="button" title={t("mrgTake")} onClick={() => takeInfo(k)} className={`${take} mt-1 truncate text-sm`}>↑ {fileInfo(k)}</button>
                  : <span className="mt-1 block truncate text-center text-xs text-slate-400">{t("mrgFile")}: {fileInfo(k) || "—"}</span>}
              </div>
            ))}
          </div>}
        </section>
        <p className="flex flex-wrap gap-x-8 text-sm font-semibold"><span>{t("mrgOld")}: {sumOf({ ...head, items: rowsNow })}</span><span className="text-slate-500">{t("mrgFile")}: {sumOf(file)}</span></p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 px-5 py-3">
        {bad && <span className="text-sm font-medium text-red-600">{t("required")}</span>}
        <button type="button" onClick={close} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
        <button type="button" onClick={save} disabled={busy || !dirty} className="flex min-w-[10rem] items-center justify-center rounded-lg bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{busy ? <Spinner size={18} /> : t("mrgSave")}</button>
      </div>
    </Modal>
  );
}
