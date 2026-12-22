import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import MissingSender from "./MissingSender";
import MissingImport from "./MissingImport";
import { missingOfDelivery, missingPrice, invoiceOf } from "../lib/missing";
import { localISO, weekStartISO } from "../lib/utils";
import { fetchAsks, logAsks, cancelAsk, cancelAsks, daysSince } from "../lib/askLog";

// what was already asked and is not answered yet (reloaded when the window gets the focus and every minute)
function useAsks() {
  const [state, setState] = useState({ rows: [], error: "" });
  const reload = useCallback(async () => {
    try { setState({ rows: await fetchAsks(), error: "" }); }
    catch (e) { setState((s) => ({ ...s, error: e.message === "NO_TABLE" ? "NO_TABLE" : "LOAD" })); }
  }, []);
  useEffect(() => { reload(); window.addEventListener("focus", reload); const id = setInterval(reload, 60000); return () => { window.removeEventListener("focus", reload); clearInterval(id); }; }, [reload]);
  return { ...state, reload };
}
const askLabel = (e) => [e.invoice ? `Delivery ${e.invoice}` : "", e.delivery.buyer, e.delivery.date].filter(Boolean).join(" · ");

// Page "Missing info": the saved deliveries that lack something (order no., colour, logo, brand, viscosity, thickness) + the requests sent to the factory.
export default function MissingPage({ list, label, role, onChanged, onEdit }) {
  const { t } = useI18n();
  const { success, error: fail } = useFeedback();
  const [tab, setTab] = useState("ask");
  const [days, setDays] = useState("a1");
  const [who, setWho] = useState("fu");                  // fu = details written on the note, price = unit price (Mrs. Siham)
  const asks = useAsks();
  const manage = ["owner", "admin", "editor"].includes(role);

  const askOf = useMemo(() => ({ fu: new Map(asks.rows.filter((a) => a.who === "fu").map((a) => [a.deliveryId, a])), price: new Map(asks.rows.filter((a) => a.who === "price").map((a) => [a.deliveryId, a])) }), [asks.rows]);
  const entries = useMemo(() => {
    const day = (n) => localISO(new Date(Date.now() - n * 86400000));
    const added = (d) => (d.createdAt ? localISO(new Date(d.createdAt)) : "");           // the day the delivery was SAVED in the system
    // "added" = the day the delivery was SAVED. Our week runs Saturday -> Thursday: "this week" = since the last Saturday (on a Saturday: only what was added today so far)
    const keep = (d) => (days === "all" ? true : days === "a1" ? added(d) >= day(0) : days === "ay" ? added(d) === day(1) : days === "aw" ? added(d) >= weekStartISO() : days === "a7" ? added(d) >= day(6) : d.date >= day(Number(days)));
    return list.filter(keep)
      .map((d) => ({ key: d.id, delivery: { ...d, buyer: label(d) }, raw: d, missing: who === "price" ? missingPrice(d) : missingOfDelivery(d), invoice: invoiceOf(d), saved: true, ask: askOf[who].get(d.id) }))
      .filter((e) => e.missing.length);
  }, [list, days, askOf, label, who]);

  // asked, not answered, and the delivery still lacks it (oldest first). When the delivery is complete the ask is answered: it leaves the list by itself.
  const waiting = useMemo(() => {
    const byId = new Map(list.map((d) => [d.id, d]));
    const mk = (w) => asks.rows.filter((a) => a.who === w).map((a) => {
      const d = byId.get(a.deliveryId);
      if (!d) return null;
      const missing = w === "price" ? missingPrice(d) : missingOfDelivery(d);
      return missing.length ? { key: a.id, delivery: { ...d, buyer: label(d) }, raw: d, missing, invoice: invoiceOf(d), saved: true, ask: a } : null;
    }).filter(Boolean);
    return { fu: mk("fu"), price: mk("price") };
  }, [asks.rows, list, label]);
  const waitCount = waiting.fu.length + waiting.price.length;
  const waitUrgent = [...waiting.fu, ...waiting.price].some((e) => daysSince(e.ask.firstAt) >= 5);
  const onSent = (w) => async (picked) => {
    try { await logAsks(picked, w, askLabel); await asks.reload(); }
    catch (e) { fail(e.message === "NO_TABLE" ? t("askNoTable") : t("askLogFail")); }
  };
  const onCancelAsk = async (a) => { try { await cancelAsk(a.id); await asks.reload(); success(t("askStopped")); } catch { fail(t("saveError")); } };
  const onCancelMany = async (list) => { try { await cancelAsks(list.map((a) => a.id)); success(t("askStopped")); } catch { fail(t("saveError")); } await asks.reload(); };
  const tabCls = (k) => `-mb-px border-b-2 px-1 pb-2.5 text-sm font-semibold ${tab === k ? "border-sky-600 text-sky-700" : "border-transparent text-slate-500 hover:text-slate-800"}`;
  return (
    <div className="space-y-4">
      <div className="flex gap-6 border-b border-slate-200">
        <button className={tabCls("ask")} onClick={() => setTab("ask")}>{t("missTabAsk")}</button>
        <button className={tabCls("wait")} onClick={() => setTab("wait")}>{t("askTabWait")}{waitCount > 0 && <span className={`ms-2 rounded-full px-2 py-0.5 text-xs ${waitUrgent ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>{waitCount}</span>}</button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex gap-1 rounded-xl bg-slate-100 p-1">
          {[["fu", "missWhoFu"], ["price", "missWhoPrice"]].map(([k, key]) => { const [name, what] = t(key).split(" · "); return (
            <button key={k} onClick={() => setWho(k)} className={`rounded-lg px-4 py-1.5 text-start ${who === k ? "bg-white shadow-sm" : "hover:bg-white/60"}`}>
              <span className={`block text-sm font-semibold ${who === k ? "text-slate-900" : "text-slate-500"}`}>{name}{tab === "wait" && waiting[k].length > 0 && <span className="ms-1.5 text-xs text-amber-700">{waiting[k].length}</span>}</span>
              <span className="block text-xs text-slate-400">{what}</span>
            </button>); })}
        </div>
        {tab === "ask" && (
          <label className="ms-auto flex items-center gap-2 text-sm text-slate-500">{t("missPeriod")}
            <select value={days} onChange={(e) => setDays(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700">
              <option value="a1">{t("missAddedToday")}</option><option value="ay">{t("missAddedYesterday")}</option><option value="aw">{t("missAddedWeek")}</option><option value="a7">{t("missAdded7")}</option><option value="30">{t("missLast30")}</option><option value="90">{t("missLast90")}</option><option value="all">{t("missAll")}</option>
            </select></label>
        )}
      </div>
      {tab === "ask" && manage && <MissingImport list={list} label={label} onChanged={onChanged} />}
      {tab === "ask" && (entries.length
        ? <MissingSender key={who} who={who} entries={entries} onEdit={manage ? onEdit : undefined} onSent={manage ? onSent(who) : undefined} />
        : <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400">{t("missNone")}</p>)}
      {tab === "wait" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">{t("askWaitHint")}</p>
          {asks.error === "NO_TABLE" && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{t("askNoTable")}</p>}
          {!waiting[who].length && asks.error !== "NO_TABLE" && <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400">{t("askWaitNone")}</p>}
          {[["fu", "askWaitFu"], ["price", "askWaitPrice"]].filter(([w]) => w === who && waiting[w].length).map(([w, key]) => (
            <MissingSender key={w} who={w} reminder entries={waiting[w]} title={`${t(key)} (${waiting[w].length})`} hint={t("askOldest").replace("{0}", daysSince(waiting[w][0].ask.firstAt))} groupByDay onEdit={manage ? onEdit : undefined} onSent={manage ? onSent(w) : undefined} onCancelAsk={manage ? onCancelAsk : undefined} onCancelMany={manage ? onCancelMany : undefined} />
          ))}
        </div>
      )}
    </div>
  );
}
