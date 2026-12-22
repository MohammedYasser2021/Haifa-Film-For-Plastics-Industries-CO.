import React, { useMemo } from "react";
import { missingInvoices } from "../lib/invoice";
import { useI18n } from "../lib/i18n";

export default function InvoiceGaps({ list }) {
  const { t } = useI18n();
  const gaps = useMemo(() => missingInvoices(list), [list]);
  if (!gaps.length) return null;
  return (
    <details className="border-b border-slate-100 px-4 py-2 text-sm text-amber-600">
      <summary className="cursor-pointer font-medium">{t("invoiceGaps")} ({gaps.length})</summary>
      <p className="mt-1 max-h-24 overflow-y-auto font-mono text-xs">{gaps.join(" , ")}</p>
    </details>
  );
}
