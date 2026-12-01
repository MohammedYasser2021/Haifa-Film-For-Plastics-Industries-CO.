import React from "react";
import { useI18n } from "../lib/i18n";
import { money } from "../lib/utils";

const TONE = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  partial: "bg-amber-50 text-amber-700 ring-amber-200",
  unpaid: "bg-red-50 text-red-700 ring-red-200",
};
// status chip of one delivery (+ what is still owed when it is not fully paid).  row = ledger.byDelivery.get(id)
export default function PayBadge({ row, currency, showRemaining = true }) {
  const { t } = useI18n();
  if (!row) return <span className="text-slate-300">—</span>;
  const late = row.remaining > 0 && row.age > 30;
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${TONE[row.status]}`}>{t(`pay_${row.status}`)}</span>
      {showRemaining && row.remaining > 0 && <span className={`whitespace-nowrap text-[11px] tabular-nums ${late ? "font-semibold text-red-600" : "text-slate-500"}`}>{money(row.remaining)} {currency}{late ? ` · ${row.age}${t("pay_dayShort")}` : ""}</span>}
    </span>
  );
}
