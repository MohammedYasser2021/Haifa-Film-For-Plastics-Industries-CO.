import React, { useState } from "react";
import { Search, X, SlidersHorizontal } from "lucide-react";
import PeriodBar from "./PeriodBar";
import SearchSelect from "./SearchSelect";
import { useI18n } from "../lib/i18n";
import { COLORS, CURRENCIES, LOGOS, VISCOSITIES, num, logoBase, localISO, deliveryCode, totals, isOther } from "../lib/utils";
import { missingOfDelivery, missingPrice } from "../lib/missing";

export const emptyFilters = { q: "", customer: "", year: "", month: "", from: "", to: "", currency: "", color: "", thick: "", qtyMin: "", qtyMax: "", sqmMin: "", sqmMax: "", totalMin: "", totalMax: "", visc: "", logo: "", miss: "", added: "" };   // miss: "" | any | fu | price      added: "" | today | 7 | 30 | m:YYYY-MM  (the day the delivery was SAVED in the system)

// has the delivery been saved in the system in the chosen period?
const addedMatch = (d, added) => {
  if (!added) return true;
  const a = d.createdAt ? localISO(new Date(d.createdAt)) : "";
  if (!a) return false;
  if (added === "today") return a === localISO();
  const back = (days) => { const x = new Date(); x.setDate(x.getDate() - days); return localISO(x); };
  if (added === "yesterday") return a === back(1);
  if (added === "week") return a >= back((new Date().getDay() + 1) % 7);   // since Saturday
  if (added === "7" || added === "30") return a >= localISO(new Date(Date.now() - (Number(added) - 1) * 86400000));
  return added.startsWith("m:") ? a.slice(0, 7) === added.slice(2) : true;
};
// totals of the WHOLE delivery (quantity, m2, amount): a range with only a minimum or only a maximum is fine
const RANGES = [["qty", "qty"], ["sqm", "sqm"], ["total", "total"]];   // [filter key, label key]
const has = (v) => String(v ?? "").trim() !== "";
const inRange = (x, min, max) => (!has(min) || x >= num(min) - 1e-9) && (!has(max) || x <= num(max) + 1e-9);
const totalsMatch = (d, f) => {
  if (!RANGES.some(([k]) => has(f[`${k}Min`]) || has(f[`${k}Max`]))) return true;
  const T = totals(d);
  if ((has(f.sqmMin) || has(f.sqmMax)) && isOther(d)) return false;   // a delivery counted in kg has no m2
  return inRange(T.qty, f.qtyMin, f.qtyMax) && inRange(T.sqm, f.sqmMin, f.sqmMax) && inRange(T.total, f.totalMin, f.totalMax);
};
const missMatch = (d, miss) => !miss || (miss === "fu" ? missingOfDelivery(d).length > 0 : miss === "price" ? missingPrice(d).length > 0 : missingOfDelivery(d).length + missingPrice(d).length > 0);

export function applyFilters(list, f, customers = []) {
  const q = f.q.trim().toLowerCase();
  const byId = new Map(customers.map((c) => [c.id, c]));
  const names = (d) => { const c = byId.get(d.customerId); return c ? `${c.nameEn} ${c.nameZh} ${c.code}`.toLowerCase() : ""; };
  return list.filter((d) =>
    addedMatch(d, f.added) && missMatch(d, f.miss) && totalsMatch(d, f) &&
    (!q || d.buyer.toLowerCase().includes(q) || d.orderNo.toLowerCase().includes(q) || deliveryCode(d).toLowerCase().includes(q.replace(/^#/, "")) || names(d).includes(q)) &&
    (!f.customer || (f.customer.startsWith("b:") ? !d.customerId && d.buyer.trim().toLowerCase() === f.customer.slice(2) : d.customerId === f.customer)) &&
    (!f.year || d.date.slice(0, 4) === f.year) && (!f.month || +d.date.slice(5, 7) === +f.month) &&
    (!f.from || d.date >= f.from) && (!f.to || d.date <= f.to) &&
    (!f.currency || d.currency === f.currency) &&
    d.items.some((i) =>
      (!f.color || i.color === f.color) && (!f.visc || i.viscosity === f.visc) && (!f.logo || logoBase(i.logo) === f.logo) &&
      (!f.thick || num(i.thickness) === num(f.thick))));
}

const inp = "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
function Label({ text, children }) {
  return <label className="block min-w-0 text-xs font-medium text-slate-500">{text}<div className="mt-1">{children}</div></label>;
}
// keys that live in the "More filters" panel (year / month are always visible in the period bar)
const PANEL_KEYS = ["from", "to", "currency", "color", "thick", "visc", "logo"];

// text of the selected period, e.g. "Nov 2026" / "2026" / "1 Nov → 30 Nov" / "All time"
export function periodLabel(f, t, m) {
  const parts = [];
  if (f.year && f.month) parts.push(`${m(+f.month)} ${f.year}`);
  else if (f.year) parts.push(f.year);
  else if (f.month) parts.push(m(+f.month));
  if (f.from || f.to) parts.push(`${f.from || "…"} → ${f.to || "…"}`);
  return parts.length ? parts.join(" · ") : t("allTime");
}

export default function Filters({ value, onChange, customers = [], list = [] }) {
  const { t, o, c, m, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const cname = (x) => (lang === "zh" ? x.nameZh || x.nameEn : x.nameEn);
  const loose = [...new Map(list.filter((d) => !d.customerId).map((d) => [d.buyer.trim().toLowerCase(), d.buyer.trim()])).entries()];
  const active = PANEL_KEYS.filter((k) => value[k]).length + RANGES.filter(([k]) => has(value[`${k}Min`]) || has(value[`${k}Max`])).length;
  const dirty = JSON.stringify(value) !== JSON.stringify(emptyFilters);
  const customerOptions = [
    { value: "", label: t("allCustomers") },
    ...customers.map((x) => ({ value: x.id, label: cname(x), sub: lang === "zh" ? x.nameEn : x.nameZh })),
    ...loose.map(([k, name]) => ({ value: `b:${k}`, label: name })),
  ];

  // months in which deliveries were saved, newest first; counts of what is missing (inside the chosen "added" period)
  const addedMonths = [...new Set(list.map((d) => (d.createdAt ? localISO(new Date(d.createdAt)).slice(0, 7) : "")).filter(Boolean))].sort().reverse();
  const inPeriod = list.filter((d) => addedMatch(d, value.added));
  const missing = { any: inPeriod.filter((d) => missMatch(d, "any")).length, fu: inPeriod.filter((d) => missMatch(d, "fu")).length, price: inPeriod.filter((d) => missMatch(d, "price")).length };
  const TONES = { slate: "border-slate-800 bg-slate-800 text-white", red: "border-red-600 bg-red-600 text-white", blue: "border-blue-600 bg-blue-600 text-white", emerald: "border-emerald-600 bg-emerald-600 text-white" };
  const pill = (on, tone) => `rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${on ? TONES[tone] : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`;

  // one removable chip per active filter, so the person always sees what the list is filtered by
  const chips = [];
  const addedLabel = (a) => a.startsWith("m:") ? `${m(+a.slice(7))} ${a.slice(2, 6)}` : t({ today: "fltToday", yesterday: "fltYesterday", week: "fltWeek" }[a] || `flt${a}`);
  if (value.miss) chips.push({ id: "miss", label: `${t("fltMissing")}: ${t({ any: "fltAny", fu: "fltFu", price: "fltPrice" }[value.miss])}`, clear: { miss: "" } });
  if (value.added) chips.push({ id: "added", label: `${t("fltAdded")}: ${addedLabel(value.added)}`, clear: { added: "" } });
  if (value.year || value.month) chips.push({ id: "period", label: periodLabel({ ...value, from: "", to: "" }, t, m), clear: { year: "", month: "" } });
  if (value.from || value.to) chips.push({ id: "range", label: `${t("from")} ${value.from || "…"} · ${t("to")} ${value.to || "…"}`, clear: { from: "", to: "" } });
  if (value.customer) chips.push({ id: "customer", label: customerOptions.find((x) => x.value === value.customer)?.label || t("customer"), clear: { customer: "" } });
  if (value.currency) chips.push({ id: "currency", label: c(value.currency), clear: { currency: "" } });
  if (value.color) chips.push({ id: "color", label: o(value.color), clear: { color: "" } });
  if (value.visc) chips.push({ id: "visc", label: `${t("viscosity")}: ${o(value.visc)}`, clear: { visc: "" } });
  if (value.logo) chips.push({ id: "logo", label: o(value.logo), clear: { logo: "" } });
  if (value.thick) chips.push({ id: "thick", label: `${t("thickness")}: ${value.thick}`, clear: { thick: "" } });
  RANGES.forEach(([k, key]) => { if (has(value[`${k}Min`]) || has(value[`${k}Max`])) chips.push({ id: k, label: `${t(key)}: ${has(value[`${k}Min`]) ? value[`${k}Min`] : "…"} – ${has(value[`${k}Max`]) ? value[`${k}Max`] : "…"}`, clear: { [`${k}Min`]: "", [`${k}Max`]: "" } }); });

  return (
    <div className="border-b border-slate-100">
      <div className="space-y-4 p-3 sm:p-4">
        {/* search + customer + more filters */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_15rem_auto]">
          <div className="relative min-w-0">
            <Search size={17} className="pointer-events-none absolute start-3 top-3 text-slate-400" />
            <input className={`${inp} pe-3`} style={{ paddingInlineStart: 40 }} placeholder={t("search")} value={value.q} onChange={set("q")} />
          </div>
          <SearchSelect className="order-3 col-span-2 min-w-0 sm:order-none sm:col-span-1" value={value.customer} onChange={(v) => onChange({ ...value, customer: v })}
            options={customerOptions} placeholder={`${t("customer")}: ${t("allCustomers")}`} />
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
            className={`flex shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition ${open || active ? "border-sky-300 bg-sky-50 text-sky-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            <SlidersHorizontal size={17} /><span className="hidden sm:inline">{t("moreFilters")}</span>
            {active > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-600 px-1 text-xs text-white">{active}</span>}
          </button>
        </div>

        <PeriodBar list={list} value={value} onChange={onChange} />

        {/* missing information: who has to answer + when the delivery was saved */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{t("fltMissing")}</span>
            {[["any", "fltAny", missing.any], ["fu", "fltFu", missing.fu], ["price", "fltPrice", missing.price]].map(([k, key, n]) => (
              <button key={k} type="button" aria-pressed={value.miss === k} onClick={() => onChange({ ...value, miss: value.miss === k ? "" : k })} className={pill(value.miss === k, k === "price" ? "blue" : k === "fu" ? "red" : "slate")}>{t(key)} <span className="opacity-60">· {n}</span></button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{t("fltAdded")}</span>
            {[["today", "fltToday"], ["yesterday", "fltYesterday"], ["week", "fltWeek"], ["7", "flt7"], ["30", "flt30"]].map(([k, key]) => (
              <button key={k} type="button" aria-pressed={value.added === k} onClick={() => onChange({ ...value, added: value.added === k ? "" : k })} className={pill(value.added === k, "emerald")}>{t(key)}</button>
            ))}
            <select value={value.added.startsWith("m:") ? value.added : ""} onChange={(e) => onChange({ ...value, added: e.target.value })} className={`rounded-full border px-3 py-1.5 text-xs font-medium outline-none ${value.added.startsWith("m:") ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>
              <option value="">{t("fltMonth")}</option>
              {addedMonths.map((k) => <option key={k} value={`m:${k}`}>{m(+k.slice(5))} {k.slice(0, 4)}</option>)}
            </select>
          </div>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {chips.map((x) => (
              <span key={x.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-200 bg-sky-50 py-1 ps-3 pe-1 text-xs font-medium text-sky-700">
                <span className="truncate">{x.label}</span>
                <button type="button" aria-label={t("clear")} onClick={() => onChange({ ...value, ...x.clear })} className="rounded-full p-1 hover:bg-sky-100"><X size={13} /></button>
              </span>
            ))}
            {dirty && <button type="button" onClick={() => onChange(emptyFilters)} className="flex items-center gap-1 px-1 text-xs font-medium text-slate-500 hover:text-slate-900">{t("clear")}</button>}
          </div>
        )}
      </div>

      {open && (
        <div className="space-y-5 border-t border-slate-100 bg-slate-50/70 p-3 sm:p-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Label text={t("from")}><input type="date" className={inp} value={value.from} onChange={set("from")} /></Label>
            <Label text={t("to")}><input type="date" className={inp} value={value.to} onChange={set("to")} /></Label>
            <Label text={t("currency")}><select className={inp} value={value.currency} onChange={set("currency")}><option value="">{t("all")}</option>{CURRENCIES.map((x) => <option key={x} value={x}>{c(x)}</option>)}</select></Label>
            <Label text={t("color")}><select className={inp} value={value.color} onChange={set("color")}><option value="">{t("all")}</option>{[...new Set([...COLORS, ...list.flatMap((d) => d.items.map((i) => i.color)), value.color].filter(Boolean))].map((x) => <option key={x} value={x}>{o(x)}</option>)}</select></Label>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">{t("advanced")}</p>
            <p className="mb-3 text-xs text-slate-400">{t("advHint")}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
              <Label text={t("thickness")}><input type="number" step="any" inputMode="decimal" className={inp} value={value.thick} onChange={set("thick")} /></Label>
              <Label text={t("viscosity")}><select className={inp} value={value.visc} onChange={set("visc")}><option value="">{t("any")}</option>{VISCOSITIES.map((x) => <option key={x} value={x}>{o(x)}</option>)}</select></Label>
              <Label text={t("logo")}><select className={inp} value={value.logo} onChange={set("logo")}><option value="">{t("any")}</option>{LOGOS.map((x) => <option key={x} value={x}>{o(x)}</option>)}</select></Label>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">{t("fltTotals")}</p>
            <p className="mb-3 text-xs text-slate-400">{t("fltTotalsHint")}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {RANGES.map(([k, key]) => (
                <Label key={k} text={t(key)}>
                  <div className="flex items-center gap-2">
                    <input type="number" step="any" inputMode="decimal" placeholder={t("fltMin")} className={inp} value={value[`${k}Min`]} onChange={set(`${k}Min`)} />
                    <span className="text-slate-300">–</span>
                    <input type="number" step="any" inputMode="decimal" placeholder={t("fltMax")} className={inp} value={value[`${k}Max`]} onChange={set(`${k}Max`)} />
                  </div>
                </Label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
