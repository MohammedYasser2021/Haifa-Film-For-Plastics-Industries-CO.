import React, { useState } from "react";
import { useI18n } from "../lib/i18n";
import { currenciesIn } from "../lib/reports";
import PeriodReport from "./PeriodReport";
import BuyersReport from "./BuyersReport";
import SalesSheet from "./SalesSheet";
import PageBanner from "./SectionArt";

export default function Reports({ list, label, customers = [] }) {
  const { t, c } = useI18n();
  const [tab, setTab] = useState("period");
  const [curSel, setCur] = useState("");
  const currencies = currenciesIn(list);
  const cur = currencies.includes(curSel) ? curSel : currencies[0] || "EGP";
  const art = tab === "sales" ? "sales" : tab === "buyers" ? "customers" : "reports";
  const sub = tab === "sales" ? t("salesSheetSub") : tab === "buyers" ? t("customersSub") : t("reportsSub");
  return (
    <>
    <PageBanner art={art} title={t(tab === "sales" ? "salesSheet" : tab === "buyers" ? "buyersReport" : "reports")} sub={sub} />
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 sm:p-4">
        <div className="flex w-full rounded-lg bg-slate-100 p-1 text-sm sm:w-auto">
          {[["period", "periodReport"], ["buyers", "buyersReport"], ["sales", "salesSheet"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-md px-3 py-2 font-medium sm:flex-none ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{t(l)}</button>)}
        </div>
        {currencies.length > 1 && tab !== "sales" && (
          <select value={cur} onChange={(e) => setCur(e.target.value)} className="ml-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500">
            {currencies.map((x) => <option key={x} value={x}>{t("currency")}: {c(x)}</option>)}
          </select>
        )}
      </div>
      {tab === "period" ? <PeriodReport list={list} cur={cur} /> : tab === "buyers" ? <BuyersReport list={list} cur={cur} label={label} /> : <SalesSheet list={list} customers={customers} />}
    </div>
    </>
  );
}
