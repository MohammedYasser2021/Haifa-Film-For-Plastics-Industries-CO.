import React, { useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import MissingSender from "./MissingSender";
import MissingImport from "./MissingImport";
import RequestsList, { useRequests } from "./RequestsList";
import { missingOfDelivery, missingPrice, invoiceOf } from "../lib/missing";
import { localISO, weekStartISO } from "../lib/utils";

// Page "Missing info": the saved deliveries that lack something (order no., colour, logo, brand, viscosity, thickness) + the requests sent to the factory.
export default function MissingPage({ list, label, role, onChanged, onEdit }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("ask");
  const [days, setDays] = useState("a1");
  const [who, setWho] = useState("fu");                  // fu = details written on the note, price = unit price (Mrs. Siham)
  const q = useRequests();
  const manage = ["owner", "admin", "editor"].includes(role);

  const askedIds = useMemo(() => new Set(q.rows.filter((r) => r.status === "open" && r.deliveryId).map((r) => r.deliveryId)), [q.rows]);
  const entries = useMemo(() => {
    const day = (n) => localISO(new Date(Date.now() - n * 86400000));
    const added = (d) => (d.createdAt ? localISO(new Date(d.createdAt)) : "");           // the day the delivery was SAVED in the system
    // "added" = the day the delivery was SAVED. Our week runs Saturday -> Thursday: "this week" = since the last Saturday (on a Saturday: only what was added today so far)
    const keep = (d) => (days === "all" ? true : days === "a1" ? added(d) >= day(0) : days === "ay" ? added(d) === day(1) : days === "aw" ? added(d) >= weekStartISO() : days === "a7" ? added(d) >= day(6) : d.date >= day(Number(days)));
    return list.filter(keep)
      .map((d) => ({ key: d.id, delivery: { ...d, buyer: label(d) }, raw: d, missing: who === "price" ? missingPrice(d) : missingOfDelivery(d), invoice: invoiceOf(d), saved: true, asked: who === "fu" && askedIds.has(d.id) }))
      .filter((e) => e.missing.length);
  }, [list, days, askedIds, label, who]);

  const openCount = q.rows.filter((r) => r.status === "open" || r.status === "answered").length;
  const tabCls = (k) => `rounded-lg px-4 py-2 text-sm font-medium ${tab === k ? "bg-sky-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={tabCls("ask")} onClick={() => setTab("ask")}>{t("missTabAsk")}</button>
        <button className={tabCls("req")} onClick={() => setTab("req")}>{t("missTabReq")}{openCount > 0 && ` (${openCount})`}</button>
        {tab === "ask" && <div className="flex overflow-hidden rounded-lg ring-1 ring-slate-200">
          {[["fu", "missWhoFu"], ["price", "missWhoPrice"]].map(([k, key]) => <button key={k} onClick={() => setWho(k)} className={`px-3 py-2 text-sm font-medium ${who === k ? "bg-amber-400 text-slate-900" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{t(key)}</button>)}
        </div>}
        {tab === "ask" && (
          <label className="ms-auto flex items-center gap-2 text-sm text-slate-500">{t("missPeriod")}
            <select value={days} onChange={(e) => setDays(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700">
              <option value="a1">{t("missAddedToday")}</option><option value="ay">{t("missAddedYesterday")}</option><option value="aw">{t("missAddedWeek")}</option><option value="a7">{t("missAdded7")}</option><option value="30">{t("missLast30")}</option><option value="90">{t("missLast90")}</option><option value="all">{t("missAll")}</option>
            </select></label>
        )}
      </div>
      {tab === "ask" && manage && <MissingImport list={list} label={label} onChanged={onChanged} />}
      {tab === "ask" && (entries.length
        ? <MissingSender key={who} who={who} entries={entries} onEdit={manage ? onEdit : undefined} />
        : <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400">{t("missNone")}</p>)}
      {tab === "req" && <RequestsList {...q} requests={q.rows} list={list} canManage={manage} canDelete={["owner", "admin"].includes(role)} onApplied={onChanged} />}
    </div>
  );
}
