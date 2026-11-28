import React, { useMemo, useState } from "react";
import { Search, X, SlidersHorizontal } from "lucide-react";
import SearchSelect from "./SearchSelect";
import { useI18n } from "../lib/i18n";
import { STAGES, coatBatches, hasVal } from "../lib/production";
import { findOption, cleanName } from "../lib/customers";

export const emptyProdFilters = { q: "", customer: "", type: "", spec: "" };

// -> [{ entry, shown }]   entry = the stored day (opens in the form), shown = the same day with only the rows that match (used for the numbers)
// A day stays in the list when at least one of its rows matches ALL the filters.  Coating works per batch (a batch is kept whole).
export function applyProdFilters(entries, stage, f, options = []) {
  const st = STAGES[stage];
  const q = f.q.trim().toLowerCase(), sp = f.spec.trim().toLowerCase();
  const typeKeys = st.lines.filter((x) => x.kind === "cat").map((x) => x.k);
  const specKeys = st.lines.filter((x) => x.kind === "spec").map((x) => x.k);
  const rowFilter = !!(f.customer || f.type || sp);
  const custOf = (l) => { const o = findOption(options, l.customer); return o ? o.value : cleanName(l.customer); };
  const custText = (l) => { const o = findOption(options, l.customer); return o ? `${o.label} ${o.sub} ${o.value}` : String(l.customer || ""); };

  // does one group of rows (a single row, or all rows of a coating batch) satisfy the filters?
  const ok = (rows, headHit) => {
    if (f.customer && !rows.some((l) => custOf(l) === f.customer)) return false;
    if (f.type && !rows.some((l) => typeKeys.some((k) => String(l[k] ?? "").trim() === f.type))) return false;
    if (sp && !rows.some((l) => specKeys.some((k) => String(l[k] ?? "").toLowerCase().includes(sp)))) return false;
    if (q && !headHit && !rows.some((l) => `${st.lines.map((x) => (x.kind === "cust" ? custText(l) : l[x.k] ?? "")).join(" ")}`.toLowerCase().includes(q))) return false;
    return true;
  };

  const out = [];
  entries.forEach((e) => {
    const headHit = !q || `${e.date} ${e.signer || ""} ${e.notes || ""}`.toLowerCase().includes(q);
    if (!rowFilter && headHit) { out.push({ entry: e, shown: e }); return; }
    const groups = stage === "coat" ? coatBatches(e.lines).map((b) => b.lines) : e.lines.map((l) => [l]);
    const keep = groups.filter((g) => ok(g, headHit));
    if (!keep.length) return;
    const lines = keep.flat();
    out.push({ entry: e, shown: lines.length === e.lines.length ? e : { ...e, lines } });
  });
  return out;
}

// the film types written in this stage (for the type list)
export function stageTypes(entries, stage) {
  const keys = STAGES[stage].lines.filter((x) => x.kind === "cat").map((x) => x.k);
  const set = new Set();
  entries.forEach((e) => e.lines.forEach((l) => keys.forEach((k) => hasVal(l[k]) && set.add(String(l[k]).trim()))));
  return [...set].sort((a, b) => a.localeCompare(b));
}

const inp = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";

// Same look as the filter bar of the deliveries list: search + customer + a "Filters" button that opens the rest.
export default function ProdFilters({ value, onChange, custOptions = [], types = [] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const active = ["customer", "type", "spec"].filter((k) => value[k]).length;
  const dirty = JSON.stringify(value) !== JSON.stringify(emptyProdFilters);
  const custList = useMemo(() => [{ value: "", label: t("allCustomers") }, ...custOptions.map((o) => ({ value: o.value, label: o.label, sub: o.sub }))], [custOptions, t]);
  const typeList = useMemo(() => [{ value: "", label: t("p_allTypes") }, ...types.map((x) => ({ value: x, label: x }))], [types, t]);
  const customerSelect = (cls) => <SearchSelect className={cls} value={value.customer} onChange={(v) => onChange({ ...value, customer: v })} options={custList} placeholder={`${t("customer")}: ${t("allCustomers")}`} />;

  return (
    <div className="border-b border-slate-100">
      <div className="flex items-center gap-2 p-3 sm:p-4">
        <div className="relative min-w-[8rem] flex-1">
          <Search size={17} className="absolute start-3 top-3 text-slate-400" />
          <input className={`${inp} pe-3`} style={{ paddingInlineStart: 40 }} placeholder={t("p_search")} value={value.q} onChange={set("q")} />
        </div>
        {customerSelect("hidden w-60 shrink-0 sm:block")}
        <button type="button" onClick={() => setOpen(!open)}
          className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition ${open || active ? "border-sky-300 bg-sky-50 text-sky-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          <SlidersHorizontal size={17} /><span className="hidden sm:inline">{t("filters")}</span>
          {active > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1 text-xs text-white">{active}</span>}
        </button>
      </div>
      {open && (
        <div className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-3 sm:p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:hidden"><span className="mb-1 block text-xs font-medium text-slate-500">{t("customer")}</span>{customerSelect("")}</div>
            <div><span className="mb-1 block text-xs font-medium text-slate-500">{t("p_filmType")}</span>
              <SearchSelect value={value.type} onChange={(v) => onChange({ ...value, type: v })} options={typeList} placeholder={t("p_allTypes")} /></div>
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-500">{t("p_specHas")}</span>
              <input className={inp} value={value.spec} onChange={set("spec")} placeholder="1240*800" autoComplete="off" /></label>
          </div>
          {dirty && <button type="button" onClick={() => onChange(emptyProdFilters)} className="flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"><X size={15} />{t("clear")}</button>}
        </div>
      )}
    </div>
  );
}
