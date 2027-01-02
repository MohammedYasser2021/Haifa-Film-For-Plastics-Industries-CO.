import React, { useMemo, useState } from "react";
import { Plus, Copy, Trash2, ClipboardPaste, CalendarDays, FlaskConical, PackageCheck } from "lucide-react";
import { arTerm } from "../lib/arTerms";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { STAGES, cleanEntry, autoVal, summarize, hasVal, uid, fmtN, fill } from "../lib/production";
import { linesToBatches, batchesToLines, batchesToRows, validateBatches } from "../lib/coating";
import CustomerSelect from "./CustomerSelect";
import SearchSelect from "./SearchSelect";
import { RAW_FILM_TYPES, OUTPUT_PRODUCT_TYPES, typeOptions } from "../lib/productTypes";
import CoatingBatches from "./CoatingBatches";

const inp = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const TONE = {
  sky: { bar: "bg-sky-500", chip: "bg-sky-50 text-sky-700 ring-sky-200", icon: "bg-sky-100 text-sky-700" },
  amber: { bar: "bg-amber-500", chip: "bg-amber-50 text-amber-700 ring-amber-200", icon: "bg-amber-100 text-amber-700" },
  emerald: { bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: "bg-emerald-100 text-emerald-700" },
};
const RAW_KEYS = { print: ["rawType", "rawSpec", "rawMeters"], coat: ["rawType", "rawSpec", "rawMeters"], blow: [] };   // line columns that sit under the first (material issue) heading of the Excel sheet
const secCard = "rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5";
function SectionHead({ icon: Icon, title, tone, extra }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONE[tone].icon}`}><Icon size={18} /></span>
      <h3 className="min-w-0 flex-1 text-sm font-bold text-slate-900 sm:text-base">{title}</h3>
      {extra}
    </div>
  );
}
const DL = { cat: "prod-cats", spec: "prod-specs" };

// The entry form of one day of one stage: date, materials of the day, and the rows of the sheet.
export default function ProductionForm({ entry, onSave, onCancel, onDate, suggest }) {
  const { t, lang } = useI18n();
  const { error, success } = useFeedback();
  const st = STAGES[entry.stage];
  const isCoat = entry.stage === "coat";
  const [d, setD] = useState(() => ({ ...entry, mats: { ...entry.mats }, lines: (entry.lines.length ? entry.lines : [{}]).map((l) => ({ _id: uid(), ...l })) }));
  const [batches, setBatches] = useState(() => (isCoat ? linesToBatches(entry.lines, entry.mats?._rows, entry.mats) : []));   // coating: the rows are shown as batches (see lib/coating.js)
  const [focusId, setFocusId] = useState(null);
  const [paste, setPaste] = useState(null);   // null = closed, string = open

  const label = (x) => (lang === "zh" ? x.zh : lang === "ar" ? arTerm(x.en) : x.en);
  const rawOpts = typeOptions(RAW_FILM_TYPES, lang), outOpts = typeOptions(OUTPUT_PRODUCT_TYPES, lang);
  const up = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const upMat = (k, v) => setD((p) => ({ ...p, mats: { ...p.mats, [k]: v } }));
  const upLine = (id, k, v) => setD((p) => ({ ...p, lines: p.lines.map((l) => (l._id === id ? { ...l, [k]: v } : l)) }));
  const addRow = () => { const id = uid(); setD((p) => ({ ...p, lines: [...p.lines, { _id: id }] })); setFocusId(id); };
  const dupRow = (i) => { const c = { ...d.lines[i], _id: uid() }; setD((p) => { const a = [...p.lines]; a.splice(i + 1, 0, c); return { ...p, lines: a }; }); setFocusId(c._id); };
  const delRow = (id) => setD((p) => ({ ...p, lines: p.lines.length > 1 ? p.lines.filter((l) => l._id !== id) : [{ _id: uid() }] }));

  const addPasted = () => {
    const rows = String(paste || "").split(/\r?\n/).filter((r) => r.trim());
    const made = rows.map((r) => { const c = r.split("\t"); const o = { _id: uid() }; st.lines.forEach((f, i) => { if (hasVal(c[i])) o[f.k] = c[i].trim(); }); return o; });
    if (!made.length) return;
    if (isCoat) {   // pasted rows are grouped into batches by the same rule as the sheet (a row with batch data starts a new batch, the others are its specs)
      const added = linesToBatches(made.map(({ _id, ...l }) => l));
      setBatches((p) => [...p.filter((b) => batchesToLines([b]).length), ...added]);
    } else setD((p) => ({ ...p, lines: [...p.lines.filter((l) => Object.keys(l).some((k) => k !== "_id" && hasVal(l[k]))), ...made] }));
    success(`${made.length} ${t("p_pasteN")}`); setPaste(null);
  };

  const clean = useMemo(() => {
    if (!isCoat) return cleanEntry({ ...d, lines: d.lines.map(({ _id, ...l }) => l) });
    const { lines, matRows } = batchesToRows(batches);   // coating: glue / cross-linker / mesh are typed on each row (nothing is added together)
    return cleanEntry({ ...d, mats: { _rows: matRows }, lines });
  }, [d, batches, isCoat]);
  const sum = useMemo(() => summarize(entry.stage, [clean]), [clean, entry.stage]);
  const batchErrors = useMemo(() => (isCoat ? validateBatches(batches, entry.lines) : []), [batches, isCoat, entry.lines]);   // values already stored are never blocked

  const submit = () => {
    if (!d.date) return error(t("p_needDate"));
    if (!clean.lines.length && !Object.keys(clean.mats).length) return error(t("p_needData"));
    if (batchErrors.length) return error(fill(t(`pv_${batchErrors[0].code}`), ...batchErrors[0].args.map(String)));
    onSave(clean);
  };

  const rawN = RAW_KEYS[st.key].length;
  // Every row is a card (like a coating batch) - fields wrap by screen width and can never leave the container.
  // phones: 2 columns (types / customer / notes full width, spec + numbers side by side)   tablets and desktops: 3 per line
  const SPAN = { cat: "col-span-2 sm:col-span-2", spec: "col-span-1 sm:col-span-2", num: "col-span-1 sm:col-span-2", text: "col-span-2 sm:col-span-2", cust: "col-span-2 sm:col-span-2" };
  const lab = "mb-1 block text-xs font-medium leading-tight text-slate-500";
  const field = (ln, f, i, isLastRow, isLastField) => {
    const auto = f.kind === "num" ? autoVal(entry.stage, ln, f.k) : "";
    if (f.kind === "cust") return (
      <div key={f.k} className={`min-w-0 ${SPAN.cust}`}>
        <span className={lab}>{label(f)}</span>
        <CustomerSelect value={ln[f.k] ?? ""} onChange={(v) => upLine(ln._id, f.k, v)} suggest={suggest} />
      </div>
    );
    if (f.kind === "cat") return (
      <div key={f.k} className={`min-w-0 ${SPAN.cat}`}>
        <span className={lab}>{label(f)}</span>
        <SearchSelect compact value={ln[f.k] ?? ""} onChange={(v) => upLine(ln._id, f.k, v)} options={f.k === "outType" ? outOpts : rawOpts} showUnknown clearLabel={t("p_clearValue")} placeholder={t("p_choose")} />
      </div>
    );
    return (
      <label key={f.k} className={`block min-w-0 ${SPAN[f.kind] || SPAN.text}`}>
        <span className={lab}>{label(f)}</span>
        <input className={`${inp} ${f.kind === "num" ? "text-end tabular-nums" : ""}`} value={ln[f.k] ?? ""} placeholder={auto !== "" ? String(auto) : ""}
          inputMode={f.kind === "num" ? "decimal" : undefined} list={DL[f.kind]} autoComplete="off" autoFocus={ln._id === focusId && i === 0}
          onChange={(e) => upLine(ln._id, f.k, e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && isLastRow && isLastField) { e.preventDefault(); addRow(); } }} />
      </label>
    );
  };
  const GroupChip = ({ children }) => <p className={`mb-2 mt-4 inline-block rounded-md px-2.5 py-1 text-[11px] font-bold ring-1 first:mt-0 ${TONE[st.tone].chip}`}>{children}</p>;

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto bg-slate-50 p-3 sm:space-y-5 sm:p-6">
        <datalist id="prod-specs">{suggest.specs.map((v) => <option key={v} value={v} />)}</datalist>

        <div className={secCard}>
          <SectionHead icon={CalendarDays} tone={st.tone} title={`${t("p_date")} / ${t("p_signer")}`} />
          <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">{t("p_date")}</span>
              <input type="date" className={inp} value={d.date} onChange={(e) => { up("date", e.target.value); onDate?.(e.target.value); }} /></label>
            <label className="block sm:col-span-2"><span className="mb-1 block text-xs font-medium text-slate-500">{t("p_signer")}</span>
              <input className={inp} value={d.signer} onChange={(e) => up("signer", e.target.value)} /></label>
          </div>
        </div>

        {!isCoat && <section className={secCard}>
          <SectionHead icon={FlaskConical} tone={st.tone} title={label(st.groups[0])} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {st.mats.map((mt) => (
              <label key={mt.k} className="block min-w-0"><span className="mb-1 block text-xs font-medium leading-tight text-slate-500">{label(mt)}</span>
                <input className={`${inp} ${mt.text ? "" : "text-end tabular-nums"}`} inputMode={mt.text ? undefined : "decimal"} value={d.mats[mt.k] ?? ""} onChange={(e) => upMat(mt.k, e.target.value)} /></label>
            ))}
          </div>
        </section>}

        <section className={secCard}>
          <SectionHead icon={PackageCheck} tone={st.tone} title={`${label(st.groups[1])}`}
            extra={<>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${TONE[st.tone].chip}`}>{isCoat ? batches.length : clean.lines.length}</span>
              <button type="button" onClick={() => setPaste(paste === null ? "" : null)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><ClipboardPaste size={14} /><span className="hidden sm:inline">{t("p_paste")}</span></button>
            </>} />

          {paste !== null && (
            <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
              <p className="mb-2 text-xs text-slate-600">{t("p_pasteHint")} <b>{st.lines.map(label).join(" | ")}</b></p>
              <textarea autoFocus rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} className={`${inp} font-mono text-xs`} />
              <button type="button" onClick={addPasted} className="mt-2 rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-700">{t("p_pasteAdd")}</button>
            </div>
          )}

          {isCoat ? <CoatingBatches batches={batches} onChange={setBatches} suggest={suggest} errors={batchErrors} /> : (<>
          <div className="space-y-4">
            {d.lines.map((ln, i) => {
              const isLast = i === d.lines.length - 1;
              const rawFields = st.lines.slice(0, rawN), outFields = st.lines.slice(rawN);   // same two groups as the Excel sheet
              return (
                <div key={ln._id} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-800">{t("p_row")} {i + 1}</h4>
                    <div className="flex gap-1">
                      <button type="button" title={t("p_dupRow")} onClick={() => dupRow(i)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-sky-600"><Copy size={16} /></button>
                      <button type="button" title={t("p_delRow")} onClick={() => delRow(ln._id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                    </div>
                  </div>
                  {rawN > 0 && <>
                    <GroupChip>{label(st.groups[0])}</GroupChip>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">{rawFields.map((f, fi) => field(ln, f, fi, isLast, false))}</div>
                  </>}
                  <GroupChip>{label(st.groups[1])}</GroupChip>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">{outFields.map((f, fi) => field(ln, f, rawN + fi, isLast, fi === outFields.length - 1))}</div>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={addRow} className="mt-3 flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:border-sky-400 hover:text-sky-600"><Plus size={16} />{t("p_addRow")}</button>
          </>)}
        </section>

        <label className={`${secCard} block`}><span className="mb-1 block text-sm font-bold text-slate-900">{t("p_notes")}</span>
          <textarea rows={2} className={inp} value={d.notes} onChange={(e) => up("notes", e.target.value)} /></label>
      </div>

      <div className="safe-b flex flex-col gap-3 border-t border-slate-200 bg-white px-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-800">{t("p_totals")}:</span>{" "}
          {st.stats.slice(1).map(([lab, get], i) => <span key={lab}>{i > 0 && " · "}{t(lab)} <b className="tabular-nums text-slate-900">{fmtN(get(sum))}</b></span>)}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("p_cancel")}</button>
          <button type="button" onClick={submit} className="rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700">{t("p_save")}</button>
        </div>
      </div>
    </>
  );
}
