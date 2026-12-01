import React, { useEffect, useMemo, useState } from "react";
import { Search, Download, Copy, AlertTriangle, PackageX, Truck, Inbox } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { PageLoader } from "./Spinner";
import Modal from "./Modal";
import { LotChip, lotLine } from "./LotPicker";
import { fetchEntries } from "../lib/productionApi";
import { lotsFromEntries, lotMatches, indexTrace, resolveLink, normLot, sigOf, snapshotOf } from "../lib/trace";
import { totals, plain, dateText } from "../lib/utils";
import { exportTable } from "../lib/exportReport";
import { fmtN } from "../lib/production";

const card = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";
const chip = (on) => `shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition ${on ? "bg-sky-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`;

// Traceability: batch -> which customers / deliveries got it  (the "quality complaint" screen),  and  delivery -> its batches.
export default function TracePage({ list, label, missing, onOpenDelivery }) {
  const { t, lang } = useI18n();
  const { success, error } = useFeedback();
  const [entries, setEntries] = useState(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const [view, setView] = useState("all");            // all | shipped | unshipped
  const [open, setOpen] = useState(null);             // lot code shown in the window

  useEffect(() => { fetchEntries().then(setEntries).catch(() => { setEntries([]); error(t("tr_loadError")); }); }, []);   // eslint-disable-line

  const lots = useMemo(() => lotsFromEntries(entries || []), [entries]);
  const { lotMap, byLot } = useMemo(() => indexTrace(lots, list), [lots, list]);

  // lots + the typed codes that match nothing in production (still traceable)
  const unknown = useMemo(() => [...byLot.keys()].filter((k) => !lotMap.has(k)).map((k) => ({ code: k, stage: byLot.get(k)[0].link.stage || "", date: "", plan: "", customer: "", type: "", specs: [], meters: 0, unknown: true })), [byLot, lotMap]);
  const rows = useMemo(() => [...lots, ...unknown].filter((l) => (stage === "all" || l.stage === stage || (l.unknown && stage === "all")) && (lotMatches(l, q) || byLot.get(normLot(l.code))?.some((x) => `${label(x.delivery)} ${x.delivery.orderNo}`.toLowerCase().includes(q.trim().toLowerCase())))
    && (view === "all" || (view === "shipped") === (byLot.get(normLot(l.code))?.length > 0))), [lots, unknown, stage, q, view, byLot, label]);

  if (missing) return <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{t("tr_setup")}</div>;
  if (entries === null) return <PageLoader />;

  const lot = open ? [...lots, ...unknown].find((l) => normLot(l.code) === normLot(open)) : null;
  const hits = lot ? byLot.get(normLot(lot.code)) || [] : [];

  const exportAffected = (l, h) => exportTable({
    filename: `batch-${l.code}.xlsx`, title: `${t("tr_affected")} — ${l.code}`, sheet: "Batch",
    headers: [t("customer"), t("orderNo"), t("date"), t("qty"), t("sqm"), t("tr_note")],
    rows: h.map(({ delivery: d, link }) => { const T = totals(d); return [label(d), d.orderNo, d.date, T.qty, T.sqm, link.note || ""]; }),
    kinds: ["text", "text", "text", "int", "num", "text"], sumCols: [3, 4],
  });
  const copyList = async (l, h) => {
    const text = `${l.code}${l.date ? ` (${l.date})` : ""}\n` + h.map(({ delivery: d }) => `- ${label(d)} | ${d.orderNo || "—"} | ${d.date}`).join("\n");
    try { await navigator.clipboard.writeText(text); success(t("copied")); } catch { error(t("saveError")); }
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 sm:p-4">
          <div className="relative min-w-[14rem] flex-1"><Search size={16} className="pointer-events-none absolute start-3 top-3 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tr_searchAll")} className="w-full rounded-lg border border-slate-200 bg-white py-2.5 ps-9 pe-3 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" /></div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
            {[["all", t("tr_allStages")], ["blow", t("p_blow")], ["print", t("p_print")], ["coat", t("p_coat")]].map(([k, l]) => <button key={k} className={chip(stage === k)} onClick={() => setStage(k)}>{l}</button>)}
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1">
            {[["all", t("all")], ["shipped", t("tr_shipped")], ["unshipped", t("tr_unshipped")]].map(([k, l]) => <button key={k} className={chip(view === k)} onClick={() => setView(k)}>{l}</button>)}
          </div>
        </div>
        <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">{t("tr_pageHint")}</p>

        {rows.length === 0 ? <div className="flex flex-col items-center gap-2 p-14 text-slate-400"><Inbox size={36} /><p className="text-sm">{t("tr_none")}</p></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80"><tr>{["tr_batch", "date", "tr_what", "tr_customers"].map((k) => <th key={k} className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">{t(k)}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, 400).map((l) => {
                  const h = byLot.get(normLot(l.code)) || [];
                  const names = [...new Set(h.map((x) => label(x.delivery)))];
                  return (
                    <tr key={l.code} onClick={() => setOpen(l.code)} className="cursor-pointer transition hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3"><LotChip stage={l.stage}>{l.code}</LotChip></td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{l.date || "—"}</td>
                      <td className="max-w-[22rem] truncate px-4 py-3 text-slate-700">{l.unknown ? <span className="text-xs text-slate-400">{t("tr_manual")}</span> : lotLine(l)}</td>
                      <td className="px-4 py-3">{names.length ? <span className="flex items-center gap-1.5 text-slate-800"><Truck size={14} className="shrink-0 text-emerald-600" /><span className="truncate">{names.slice(0, 2).join(", ")}{names.length > 2 ? ` +${names.length - 2}` : ""}</span></span> : <span className="flex items-center gap-1.5 text-xs text-slate-400"><PackageX size={14} />{t("tr_notShipped")}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {lot && (
        <Modal size="max-w-3xl" title={lot.code} subtitle={lot.unknown ? t("tr_manual") : `${t(`p_${lot.stage}`)} · ${dateText(lot.date, lang)}`} onClose={() => setOpen(null)}>
          <div className="min-h-0 flex-1 space-y-4 overflow-auto bg-slate-50/60 p-4 sm:p-6">
            {!lot.unknown && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-4">
                {[[t("tr_plan"), lot.plan || "—"], [t("customer"), lot.customer || "—"], [t("tr_film"), lot.type || "—"], [t("p_outMeters"), lot.meters ? fmtN(lot.meters) : "—"]].map(([k, v]) => <div key={k} className="min-w-0"><p className="text-xs text-slate-500">{k}</p><p className="truncate font-semibold text-slate-900">{v}</p></div>)}
                {lot.specs.length > 0 && <div className="col-span-2 sm:col-span-4"><p className="text-xs text-slate-500">{t("p_specs")}</p><p className="font-mono text-xs text-slate-800">{lot.specs.join("   ")}</p></div>}
              </div>
            )}
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><Truck size={16} className="text-emerald-600" />{t("tr_wentTo")} <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs">{hits.length}</span></h3>
              {hits.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">{t("tr_notShippedLong")}</p> : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50/80"><tr>{["customer", "orderNo", "date", "qty", "sqm"].map((k) => <th key={k} className="px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">{t(k)}</th>)}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {hits.map(({ delivery: d, link }) => { const T = totals(d); const ch = !lot.unknown && link.snapshot && Object.keys(link.snapshot).length && sigOf(snapshotOf(lot)) !== sigOf(link.snapshot); return (
                        <tr key={d.id} className="cursor-pointer hover:bg-slate-50/70" onClick={() => { setOpen(null); onOpenDelivery?.(d); }}>
                          <td className="px-4 py-2.5 font-medium text-sky-700">{label(d)}{ch && <AlertTriangle size={13} className="ms-1.5 inline text-amber-500" title={t("tr_changed")} />}</td>
                          <td className="px-4 py-2.5"><span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">{d.orderNo || "—"}</span></td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{d.date}</td>
                          <td className="px-4 py-2.5 tabular-nums">{plain(T.qty)}</td>
                          <td className="px-4 py-2.5 tabular-nums">{plain(T.sqm)}</td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
              )}
              {hits.some((x) => x.link.note) && <ul className="mt-2 space-y-0.5 text-xs text-slate-500">{hits.filter((x) => x.link.note).map((x) => <li key={x.delivery.id}>{label(x.delivery)}: {x.link.note}</li>)}</ul>}
            </div>
          </div>
          {hits.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-white px-4 py-3 sm:px-6">
              <button onClick={() => copyList(lot, hits)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Copy size={15} />{t("copy")}</button>
              <button onClick={() => exportAffected(lot, hits)} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"><Download size={15} />{t("tr_exportAffected")}</button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
