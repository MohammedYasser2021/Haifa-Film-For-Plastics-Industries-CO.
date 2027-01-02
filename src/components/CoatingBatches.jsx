import React, { useState } from "react";
import { Plus, Copy, Trash2, RotateCcw, AlertTriangle } from "lucide-react";
import { arTerm } from "../lib/arTerms";
import { useI18n } from "../lib/i18n";
import { STAGES, SPEC_RE, autoVal, coatLen, fill, fmtN, hasVal, uid } from "../lib/production";
import { emptyBatch, specsSum, autoTotal, withTotal, differsBy } from "../lib/coating";
import { RAW_FILM_TYPES, OUTPUT_PRODUCT_TYPES, typeOptions } from "../lib/productTypes";
import SearchSelect from "./SearchSelect";
import CustomerSelect from "./CustomerSelect";

const inp = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const lab = "mb-1 block text-xs font-medium leading-tight text-slate-500";
const Chip = ({ children }) => <p className="mb-2 mt-4 inline-block rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 first:mt-0">{children}</p>;

// Coating: one card = one production BATCH.  The batch has ONE "Output Length (Meters)" (automatic = sum of its specs, or typed by hand) and any number of specs.
export default function CoatingBatches({ batches, onChange, suggest, errors }) {
  const { t, lang } = useI18n();
  const [focusId, setFocusId] = useState(null);
  const st = STAGES.coat;
  const L = (k) => { const f = STAGES.coat.lines.find((x) => x.k === k); return lang === "zh" ? f.zh : lang === "ar" ? arTerm(f.en) : f.en; };
  const rawOpts = typeOptions(RAW_FILM_TYPES, lang), outOpts = typeOptions(OUTPUT_PRODUCT_TYPES, lang);

  const setB = (id, fn) => onChange(batches.map((b) => (b.id === id ? fn(b) : b)));
  const up = (id, k, v) => setB(id, (b) => ({ ...b, [k]: v }));
  const setSpec = (id, sid, v) => setB(id, (b) => ({ ...b, specs: b.specs.map((s) => (s._id === sid ? { ...s, spec: v } : s)) }));
  const setMat = (id, sid, k, v) => setB(id, (b) => ({ ...b, specs: b.specs.map((s) => (s._id === sid ? { ...s, mats: { ...(s.mats || {}), [k]: v } } : s)) }));
  const M = (k) => { const m = st.mats.find((x) => x.k === k); return lang === "zh" ? m.zh : lang === "ar" ? arTerm(m.en) : m.en; };
  const addSpec = (id, at) => { const n = uid(); setB(id, (b) => { const a = [...b.specs]; a.splice(at === undefined ? a.length : at, 0, { _id: n, spec: "", mats: {} }); return { ...b, specs: a }; }); setFocusId(n); };
  const dupSpec = (id, i) => { const n = uid(); setB(id, (b) => { const a = [...b.specs]; a.splice(i + 1, 0, { _id: n, spec: a[i].spec, mats: {} }); return { ...b, specs: a }; }); setFocusId(n); };
  const delSpec = (id, sid) => setB(id, (b) => ({ ...b, specs: b.specs.length > 1 ? b.specs.filter((s) => s._id !== sid) : [{ _id: uid(), spec: "", mats: {} }] }));
  // several lines pasted (from Excel) into a spec box -> one spec per line
  const pasteSpecs = (id, sid, text) => {
    const parts = String(text).split(/\r?\n|\t/).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) return false;
    setB(id, (b) => { const i = b.specs.findIndex((s) => s._id === sid); const a = [...b.specs]; a.splice(i, 1, ...parts.map((p, j) => ({ _id: uid(), spec: p, mats: j === 0 ? s0mats(b, sid) : {} }))); return { ...b, specs: a }; });
    return true;
  };
  const s0mats = (b, sid) => b.specs.find((s) => s._id === sid)?.mats || {};
  const addBatch = () => { const b = emptyBatch(); onChange([...batches, b]); setFocusId(b.specs[0]._id); };
  const dupBatch = (i) => { const c = { ...batches[i], id: uid(), specs: batches[i].specs.map((s) => ({ ...s, _id: uid(), mats: {} })) }; const a = [...batches]; a.splice(i + 1, 0, c); onChange(a); };
  const delBatch = (id) => onChange(batches.length > 1 ? batches.filter((b) => b.id !== id) : [emptyBatch()]);

  const msg = (e) => fill(t(`pv_${e.code}`), ...e.args.map(String));

  return (
    <div className="space-y-4">
      {batches.map((b, bi) => {
        const sum = specsSum(b.specs), diff = differsBy(b), n = bi + 1;
        const own = errors.filter((e) => e.args[0] === n);
        const rawAuto = autoVal("coat", { rawSpec: b.rawSpec }, "rawMeters");
        return (
          <div key={b.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-800">{t("p_batch")} {n} <span className="font-normal text-slate-400">· {b.specs.filter((s) => hasVal(s.spec)).length} {t("p_specsN")}</span></h4>
              <div className="flex gap-1">
                <button type="button" title={t("p_dupBatch")} onClick={() => dupBatch(bi)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-sky-600"><Copy size={16} /></button>
                <button type="button" title={t("p_delBatch")} onClick={() => delBatch(b.id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
              </div>
            </div>

            {/* ---- columns in the same order and with the same headings as the Excel sheet ---- */}
            <Chip>{lang === "zh" ? st.groups[0].zh : lang === "ar" ? arTerm(st.groups[0].en) : st.groups[0].en}</Chip>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <div className="col-span-2 lg:col-span-1"><span className={lab}>{L("rawType")}</span>
                <SearchSelect compact value={b.rawType} onChange={(v) => up(b.id, "rawType", v)} options={rawOpts} showUnknown clearLabel={t("p_clearValue")} placeholder={t("p_choose")} /></div>
              <label className="block"><span className={lab}>{L("rawSpec")}</span>
                <input className={inp} value={b.rawSpec} list="prod-specs" autoComplete="off" onChange={(e) => up(b.id, "rawSpec", e.target.value)} /></label>
              <label className="block"><span className={lab}>{L("rawMeters")}</span>
                <input className={`${inp} text-end tabular-nums`} inputMode="decimal" value={b.rawMeters} placeholder={rawAuto !== "" ? String(rawAuto) : ""} onChange={(e) => up(b.id, "rawMeters", e.target.value)} /></label>
            </div>

            <Chip>{lang === "zh" ? st.groups[1].zh : lang === "ar" ? arTerm(st.groups[1].en) : st.groups[1].en}</Chip>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="col-span-2 lg:col-span-2"><span className={lab}>{L("outType")}</span>
                <SearchSelect compact value={b.outType} onChange={(v) => up(b.id, "outType", v)} options={outOpts} showUnknown clearLabel={t("p_clearValue")} placeholder={t("p_choose")} /></div>

              <div className="col-span-2 lg:col-span-2">
                <span className={`${lab} flex items-center justify-between gap-2`}>
                  <span>{L("outMeters")}</span>
                  {b.totalManual
                    ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">{t("p_totalManual")}</span>
                    : <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">{t("p_totalAuto")}</span>}
                </span>
                <div className="flex gap-2">
                  <input className={`${inp} text-end text-base font-semibold tabular-nums ${b.totalManual ? "border-amber-300 bg-amber-50/40" : ""}`} inputMode="decimal" autoComplete="off"
                    value={b.totalManual ? b.total : autoTotal(b)} onChange={(e) => onChange(batches.map((x) => (x.id === b.id ? withTotal(x, e.target.value) : x)))} />
                  {b.totalManual && <button type="button" title={t("p_useSum")} onClick={() => setB(b.id, (x) => withTotal(x, ""))} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:border-sky-400 hover:text-sky-600"><RotateCcw size={14} /><span className="hidden sm:inline">{t("p_useSum")}</span></button>}
                </div>
                {b.totalManual && diff !== 0 && (
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-amber-700"><AlertTriangle size={14} className="mt-px shrink-0" />{fill(t("p_totalDiff"), fmtN(sum), `${diff > 0 ? "+" : ""}${fmtN(diff)}`)}</p>
                )}
              </div>
            </div>

            <div className="mt-3">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">{L("outSpec")} <span className="font-normal text-slate-400">· {st.mats.map((m) => (lang === "zh" ? m.zh : lang === "ar" ? arTerm(m.en) : m.en)).join(" / ")}</span></span>
                <span className="text-xs text-slate-500">{t("p_specsSum")}: <b className="tabular-nums text-slate-800">{fmtN(sum)}</b></span>
              </div>
              <div className="space-y-1.5">
                {b.specs.map((s, i) => {
                  const bad = hasVal(s.spec) && !SPEC_RE.test(s.spec);
                  const len = coatLen(s.spec);
                  return (
                    <div key={s._id} className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="w-5 shrink-0 text-end text-xs tabular-nums text-slate-400 sm:w-6">{i + 1}</span>
                      <input className={`${inp} min-w-0 flex-1 ${bad ? "border-red-300 bg-red-50/40" : ""}`} value={s.spec} list="prod-specs" autoComplete="off" placeholder="1240*800" autoFocus={s._id === focusId}
                        onChange={(e) => setSpec(b.id, s._id, e.target.value)}
                        onPaste={(e) => { if (pasteSpecs(b.id, s._id, e.clipboardData.getData("text"))) e.preventDefault(); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSpec(b.id, i + 1); } }} />
                      <span className={`w-14 shrink-0 text-end text-xs tabular-nums sm:w-20 ${bad ? "text-red-600" : "text-slate-500"}`}>{len ? `${fmtN(len)} m` : ""}</span>
                      {/* glue / cross-linker / mesh of THIS row of the sheet (written on the row, never added together) */}
                      {st.mats.map((mt) => (
                        <input key={mt.k} title={M(mt.k)} placeholder={M(mt.k).replace(/\s*\(KG\)/i, "")} aria-label={M(mt.k)} inputMode={mt.text ? undefined : "decimal"} autoComplete="off"
                          className={`${inp} w-[4.5rem] shrink-0 px-1.5 text-xs placeholder:text-[10px] ${mt.text ? "" : "text-end tabular-nums"}`} value={s.mats?.[mt.k] ?? ""} onChange={(e) => setMat(b.id, s._id, mt.k, e.target.value)} />
                      ))}
                      <button type="button" title={t("p_dupRow")} onClick={() => dupSpec(b.id, i)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-sky-600"><Copy size={15} /></button>
                      <button type="button" title={t("p_delRow")} onClick={() => delSpec(b.id, s._id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => addSpec(b.id)} className="mt-2 flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:border-sky-400 hover:text-sky-600"><Plus size={14} />{t("p_addSpec")}</button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <label className="block"><span className={lab}>{L("tubes")}</span>
                <input className={`${inp} text-end tabular-nums`} inputMode="decimal" value={b.tubes} onChange={(e) => up(b.id, "tubes", e.target.value)} /></label>
              <div className="lg:col-span-1"><span className={lab}>{L("customer")}</span><CustomerSelect value={b.customer} onChange={(v) => up(b.id, "customer", v)} suggest={suggest} /></div>
              <label className="col-span-2 block"><span className={lab}>{L("waste")}</span>
                <input className={inp} value={b.waste} autoComplete="off" onChange={(e) => up(b.id, "waste", e.target.value)} /></label>
            </div>

            {own.length > 0 && <ul className="mt-3 space-y-0.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{own.map((e, i) => <li key={i}>{msg(e)}</li>)}</ul>}
          </div>
        );
      })}
      <button type="button" onClick={addBatch} className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:border-sky-400 hover:text-sky-600"><Plus size={16} />{t("p_addBatch")}</button>
    </div>
  );
}
