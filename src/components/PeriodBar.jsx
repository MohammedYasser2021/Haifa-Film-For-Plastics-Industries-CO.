import React from "react";
import { CalendarDays } from "lucide-react";
import { useI18n } from "../lib/i18n";

// Always-visible period picker of the Deliveries page:
//   quick presets (This month / Last month / This year / All time)  +  a year select  +  a month select.
// The month is a dropdown (not 12 chips side by side), so it fits any screen width.
const sel = "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100";

export function currentPeriods(now = new Date()) {
  const y = now.getFullYear(), mo = now.getMonth() + 1;
  const prev = new Date(y, mo - 2, 1);
  return {
    thisMonth: { year: String(y), month: String(mo) },
    lastMonth: { year: String(prev.getFullYear()), month: String(prev.getMonth() + 1) },
    thisYear: { year: String(y), month: "" },
    all: { year: "", month: "" },
  };
}

export default function PeriodBar({ list, value, onChange }) {
  const { t, m } = useI18n();
  const P = currentPeriods();
  const years = [...new Set([...list.map((d) => d.date.slice(0, 4)), P.thisYear.year])].sort().reverse();
  const inYear = list.filter((d) => !value.year || d.date.startsWith(value.year));
  const counts = Array(12).fill(0);
  inYear.forEach((d) => counts[+d.date.slice(5, 7) - 1]++);

  const noRange = !value.from && !value.to;
  const isPreset = (p) => noRange && value.year === p.year && String(value.month || "") === p.month;
  const presets = [["thisMonth", "thisMonth"], ["lastMonth", "lastMonth"], ["thisYear", "thisYear"], ["all", "allTime"]];
  const apply = (p) => onChange({ ...value, ...p, from: "", to: "" });

  const chip = (active) =>
    `shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition ${active ? "bg-sky-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`;

  const pickYear = (y) => onChange({ ...value, year: y, month: y ? value.month : "" });
  const pickMonth = (mo) => onChange({ ...value, month: mo, year: mo && !value.year ? (years.includes(P.thisYear.year) ? P.thisYear.year : years[0]) : value.year });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("period")}>
        <CalendarDays size={18} className="me-1 hidden text-slate-400 sm:block" />
        {presets.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={isPreset(P[k])} className={chip(isPreset(P[k]))} onClick={() => apply(P[k])}>{t(label)}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:max-w-md">
        <select aria-label={t("year")} value={value.year} onChange={(e) => pickYear(e.target.value)} className={sel}>
          <option value="">{t("allYears")}</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select aria-label={t("monthLabel")} value={value.month} onChange={(e) => pickMonth(e.target.value)} className={sel}>
          <option value="">{t("allMonthsFull")} ({inYear.length})</option>
          {counts.map((n, i) => <option key={i} value={String(i + 1)}>{m(i + 1)} ({n})</option>)}
        </select>
      </div>
    </div>
  );
}
