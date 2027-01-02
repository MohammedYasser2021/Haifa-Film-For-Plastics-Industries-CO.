import React from "react";
import { Package, Layers, Ruler, Wallet } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { totals, money, isOther, otherLabel, num } from "../lib/utils";

const grp = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });

// Summary of the deliveries that are currently listed (so it follows every filter: month, customer, currency ...).
// Nothing is cut off: long amounts wrap, and every currency gets its own line.
export default function Stats({ list, caption }) {
  const { t } = useI18n();
  const rows = list.map(totals);
  const qty = rows.reduce((s, r) => s + r.qty, 0);
  const sqm = rows.reduce((s, r) => s + r.sqm, 0);
  const byCur = new Map();
  let unpriced = 0;
  list.forEach((d, i) => { byCur.set(d.currency, (byCur.get(d.currency) || 0) + rows[i].total); if (!rows[i].total) unpriced++; });
  const amounts = [...byCur.entries()].sort((a, b) => b[1] - a[1]);
  // deliveries written in another unit (e.g. kg) add no m2: their own totals are shown under the m2 figure
  const other = new Map();
  list.forEach((d, i) => { if (isOther(d)) { const u = otherLabel(d) || "?"; other.set(u, (other.get(u) || 0) + num(rows[i].other)); } });

  const val = "mt-0.5 text-lg font-semibold leading-tight text-slate-900 [overflow-wrap:anywhere] sm:text-xl";
  const Card = ({ Icon, tone, label, className = "", children }) => (
    <div className={`flex min-w-0 items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:gap-4 sm:p-4 ${className}`}>
      <div className={`shrink-0 rounded-xl p-2 sm:p-3 ${tone}`}><Icon size={22} /></div>
      <div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{label}</p>{children}</div>
    </div>
  );

  return (
    <section className="mb-4 sm:mb-6" aria-label={t("summaryFor")}>
      {caption && <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-500">{t("summaryFor")} <span className="rounded-full bg-sky-50 px-2.5 py-1 font-medium text-sky-700">{caption}</span></p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Card Icon={Package} tone="bg-sky-50 text-sky-600" label={t("count")}><p className={val}>{grp(list.length)}</p></Card>
        <Card Icon={Layers} tone="bg-sky-50 text-sky-600" label={t("qty")}><p className={val}>{grp(qty)}</p></Card>
        <Card Icon={Ruler} tone="bg-amber-50 text-amber-600" label={`${t("sqmShipped")} (m²)`} className="col-span-2">
          <p className={val}>{grp(sqm)}</p>
          {[...other.entries()].map(([u, v]) => <p key={u} className="text-xs text-slate-500">+ {grp(v)} {u}</p>)}
        </Card>
        <Card Icon={Wallet} tone="bg-emerald-50 text-emerald-600" label={t("shipValue")} className="col-span-2">
          {amounts.length ? (
            <div className="mt-0.5 space-y-0.5">
              {amounts.map(([cur, v]) => (
                <p key={cur} className="text-lg font-semibold leading-tight text-slate-900 [overflow-wrap:anywhere] sm:text-xl">
                  {money(v)} <span className="text-sm font-medium text-slate-500">{cur}</span>
                </p>
              ))}
            </div>
          ) : <p className={val}>—</p>}
          {unpriced > 0 && <p className="mt-1 text-xs text-slate-400">{t("unpricedN").replace("{0}", unpriced)}</p>}
        </Card>
      </div>
    </section>
  );
}
