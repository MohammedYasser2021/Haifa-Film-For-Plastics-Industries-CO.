import React from "react";
import { useI18n } from "../lib/i18n";

const fill = (s, args) => args.reduce((x, a, i) => x.replaceAll(`{${i}}`, String(a)), s);

// Short status of an imported delivery: what is missing, plus (once per kind) anything that blocks saving.
export default function IssueShort({ row }) {
  const { t } = useI18n();
  const errors = row.issues.filter((i, k) => i.level === "error" && row.issues.findIndex((x) => x.code === i.code) === k);
  return (
    <>
      {row.missing?.length > 0 && <p className="mt-1 text-xs font-medium text-amber-700">{t("navMissing")}: {row.missing.map((m) => t(`miss_${m.field}`)).join(", ")}</p>}
      {errors.map((i) => <p key={i.code} className="mt-1 text-xs font-medium text-red-600">{fill(t(`iss_${i.code}`), i.args)}</p>)}
    </>
  );
}
