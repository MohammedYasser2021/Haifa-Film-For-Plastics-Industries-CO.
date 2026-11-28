import React from "react";
import { useI18n } from "../lib/i18n";
import { presetRange } from "../lib/production";

const PRESETS = [["today", "p_today"], ["month", "p_thisMonth"], ["lastMonth", "p_lastMonth"], ["year", "p_thisYear"], ["all", "p_allTime"]];
const inp = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100";

// quick period chips + free from/to dates.  value = { preset, from, to }
export default function ProdRange({ value, onChange }) {
  const { t } = useI18n();
  const chip = (on) => `shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition ${on ? "bg-sky-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {PRESETS.map(([k, lab]) => <button key={k} type="button" className={chip(value.preset === k)} onClick={() => onChange(presetRange(k))}>{t(lab)}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
        <span>{t("p_from")}</span><input type="date" className={inp} value={value.from} onChange={(e) => onChange({ preset: "custom", from: e.target.value, to: value.to })} />
        <span>{t("p_to")}</span><input type="date" className={inp} value={value.to} onChange={(e) => onChange({ preset: "custom", from: value.from, to: e.target.value })} />
      </div>
    </div>
  );
}
