import React, { useMemo, useState } from "react";
import { MessageCircle, Copy, AlertTriangle, FileSpreadsheet, Pencil, Clock, X, Check } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { buildMessages, buildPriceMessages, waLink, rowsText, invoiceOf, getPhone, setPhone as savePhone, RECIPIENTS, PRICE_ALSO, tooLong } from "../lib/missing";
import { downloadMissingExcel } from "../lib/exportMissing";
import { dateText, deliveryCode, localISO } from "../lib/utils";
import { daysSince, lateLevel, LATE_DAYS } from "../lib/askLog";

const fill = (s, ...a) => a.reduce((x, v, i) => x.replaceAll(`{${i}}`, String(v)), s);
export const MissChips = ({ entry, t }) => (
  <div className="mt-1.5 flex flex-wrap gap-1.5">
    {entry.missing.map((m) => {
      const rows = rowsText(entry.delivery, m.rows);
      return <span key={m.field} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">{t(`miss_${m.field}`)}{rows && <span className="font-normal text-amber-700" dir="ltr"> · {rows}</span>}</span>;
    })}
  </div>
);

const LEVEL = { ok: "bg-sky-50 text-sky-700", late: "bg-amber-100 text-amber-800 ring-1 ring-amber-300", urgent: "bg-red-100 text-red-700 ring-1 ring-red-300" };
// "Asked 3 days ago · sent 2 times" - amber from 2 days, red from 5
export function AskBadge({ ask, t }) {
  if (!ask) return null;
  const d = daysSince(ask.firstAt), last = daysSince(ask.lastAt);
  return (
    <span className={`ms-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL[lateLevel(ask.firstAt)]}`}>
      <Clock size={11} />{d === 0 ? t("askToday") : fill(t("askDaysAgo"), d)}
      {ask.count > 1 && <span className="font-normal"> · {fill(t("askTimes"), ask.count)}{last === 0 ? ` (${t("askRemindedToday")})` : ""}</span>}
    </span>
  );
}

// a red button that asks for a second click before removing many at once
function StopButton({ label, t, onConfirm }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} onBlur={() => setSure(false)} onClick={async (ev) => { if (!sure) { ev.currentTarget.focus(); setSure(true); return; } setBusy(true); await onConfirm(); setBusy(false); setSure(false); }} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${sure ? "border-red-600 bg-red-600 text-white" : "border-red-200 bg-white text-red-600 hover:bg-red-50"}`}><X size={13} />{sure ? t("askStopSure") : label}</button>
  );
}

// entries: [{ key, delivery, missing, invoice?, saved, ask? }]   ask = { id, firstAt, lastAt, count } when it was already asked and not answered yet
// reminder: the list of what is still waiting (a reminder message is written and the late ones are ticked)
// onSent(picked): called when the message is sent / copied / the Excel is downloaded, to write it in the log
// onCancelAsk(ask): "it was not really sent" / "stop waiting for this one"
// Lists what every delivery note is missing and sends ONE message on WhatsApp (link with the text ready) or copies it.
// Unit prices (who = "price") go to Ms. Siham AND to Bessie.
export default function MissingSender({ entries, title, hint, who = "fu", onEdit, reminder = false, groupByDay = false, onSent, onCancelAsk, onCancelMany }) {
  const { t, lang } = useI18n();
  const { success, error } = useFeedback();
  const [pick, setPick] = useState({});                 // key -> true / false ; untouched = on, unless it was already asked
  const [phone, setPhone] = useState(() => getPhone(who));
  const price = who === "price";
  const [phone2, setPhone2] = useState(() => getPhone(PRICE_ALSO.key));
  const targets = price ? [{ name: RECIPIENTS.price.name, phone }, { name: PRICE_ALSO.name, phone: phone2, second: true }] : [{ name: RECIPIENTS[who].name, phone }];
  const isOn = (e) => pick[e.key] ?? (reminder ? !!e.ask && daysSince(e.ask.lastAt) >= LATE_DAYS : !e.ask);
  const picked = entries.filter(isOn);
  const remind = reminder || (picked.length > 0 && picked.every((e) => e.ask));   // everything chosen was already asked: it is a reminder
  const messages = useMemo(() => (price ? buildPriceMessages : buildMessages)(picked, { url: "", reminder: remind }), [picked.map((e) => e.key).join("|"), price, remind]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Bessie gets the same list, greeted by her own name
  const messages2 = useMemo(() => (price ? buildPriceMessages(picked, { name: PRICE_ALSO.name, reminder: remind }) : []), [picked.map((e) => e.key).join("|"), price, remind]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the preview can be edited: what is typed is what gets sent (it is dropped when the ticked deliveries change)
  const [drafts, setDrafts] = useState({});
  const [viewIdx, setViewIdx] = useState(0);
  const bases = price ? [messages[0] || "", messages2[0] || ""] : [messages[0] || ""];
  const textOf = (i) => (drafts[i]?.base === bases[i] ? drafts[i].text : bases[i]);
  const view = price ? viewIdx : 0;
  const long = bases.some((_, i) => tooLong(textOf(i)));
  // groupByDay: the deliveries asked on the same day stay together under one heading ("Sent 14 Dec · 7 days ago · 10 deliveries")
  const groups = useMemo(() => {
    if (!groupByDay) return [{ day: "", items: entries }];
    const m = new Map();
    entries.forEach((e) => { const k = localISO(new Date(e.ask.firstAt)); m.set(k, [...(m.get(k) || []), e]); });
    return [...m.entries()].map(([day, items]) => ({ day, items })).reverse();   // today first
  }, [entries, groupByDay]);
  const setGroup = (items, on) => setPick((p) => ({ ...p, ...Object.fromEntries(items.map((e) => [e.key, on])) }));
  const allOn = entries.length > 0 && picked.length === entries.length;
  const unsaved = picked.some((e) => !e.saved);

  const dayName = (day) => (day === localISO(new Date()) ? t("askDayToday") : day === localISO(new Date(Date.now() - 86400000)) ? t("askDayYesterday") : dateText(day, lang));
  const sent = () => onSent?.(picked);   // only the WhatsApp button (and "Mark as sent") write the log: copying or downloading the Excel is not sending
  const markSent = async () => { await onSent?.(picked); success(t("askMarkedSent")); };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); }
    catch { const a = document.createElement("textarea"); a.value = text; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); }
    success(t("missCopied"));
  };
  const send = (i) => { if (tooLong(textOf(i))) copy(textOf(i)); sent(); };
  const excel = async () => { try { await downloadMissingExcel(picked, who); success(t("downloaded")); } catch { error(t("exportError")); } };

  const btn = "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-900">{title || fill(t("missCount"), entries.length)}</h3>
          {onCancelMany && <StopButton label={fill(t("askStopAll"), entries.length)} t={t} onConfirm={() => onCancelMany(entries.map((e) => e.ask))} />}
        </div>
        {hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 accent-sky-600" checked={allOn} onChange={() => setPick(Object.fromEntries(entries.map((e) => [e.key, !allOn])))} />{t("missSelectAll")} <span className="text-slate-400">· {fill(t("missSelected"), picked.length)}</span></label>
      </div>

      <ul className="max-h-[26rem] divide-y divide-slate-100 overflow-y-auto">
        {groups.map((g) => (
          <React.Fragment key={g.day || "all"}>
            {groupByDay && (() => {
              const on = g.items.every(isOn), first = g.items[0].ask.firstAt;
              return (
                <li className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-slate-200 bg-slate-100 px-5 py-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 shrink-0 accent-sky-600" checked={on} onChange={() => setGroup(g.items, !on)} />
                  <b className="text-slate-800">{dayName(g.day)}</b>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL[lateLevel(first)]}`}>{fill(t("askBatchCount"), g.items.length)}</span>
                  {onCancelMany && <span className="ms-auto"><StopButton label={t("askStopDay")} t={t} onConfirm={() => onCancelMany(g.items.map((e) => e.ask))} /></span>}
                </li>
              );
            })()}
            {g.items.map((e) => (
          <li key={e.key} className="flex gap-3 px-5 py-3">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-sky-600" checked={isOn(e)} onChange={() => setPick((p) => ({ ...p, [e.key]: !isOn(e) }))} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-800">
                <span className="me-1.5 rounded-md bg-sky-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-sky-700" title={t("idLabel")}>{deliveryCode(e.delivery)}</span>
                <b>{(e.invoice || invoiceOf(e.delivery)) ? `#${e.invoice || invoiceOf(e.delivery)}` : "—"}</b>
                <span className="text-slate-500"> · {e.delivery.date ? dateText(e.delivery.date, lang) : "—"} · {e.delivery.buyer || "—"}</span>
                {e.delivery.orderNo && <span className="font-mono text-xs text-slate-400"> · {e.delivery.orderNo}</span>}
                {(!groupByDay || e.ask?.count > 1) && <AskBadge ask={e.ask} t={t} />}
              </p>
              <MissChips entry={e} t={t} />
            </div>
            {onCancelAsk && e.ask && <button type="button" onClick={() => onCancelAsk(e.ask)} title={t("askStopWaiting")} aria-label={t("askStopWaiting")} className="flex h-9 shrink-0 items-center gap-1 self-start rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"><X size={14} /></button>}
            {onEdit && e.raw && <button type="button" onClick={() => onEdit(e.raw)} className="flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"><Pencil size={14} />{t("editDelivery")}</button>}
          </li>
            ))}
          </React.Fragment>
        ))}
      </ul>

      <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
        <label className="block max-w-xs text-xs font-medium text-slate-500">{RECIPIENTS[who].name} · {t("missPhone")}
          <input dir="ltr" inputMode="tel" value={phone} onChange={(ev) => { setPhone(ev.target.value); savePhone(who, ev.target.value); }} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800" /></label>
        {price && <label className="block max-w-xs text-xs font-medium text-slate-500">{PRICE_ALSO.name} · {t("missPhone")}
          <input dir="ltr" inputMode="tel" value={phone2} onChange={(ev) => { setPhone2(ev.target.value); savePhone(PRICE_ALSO.key, ev.target.value); }} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800" /></label>}
        {long && <p className="text-xs text-amber-700">{t("missPasteHint")}</p>}
        {messages.length > 0 && <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><summary className="cursor-pointer font-medium text-slate-600">{t("missPreviewEdit")}</summary>
          {price && <div className="mt-3 inline-flex gap-1 rounded-lg bg-slate-100 p-1">{targets.map((tg, i) => <button type="button" key={tg.name} onClick={() => setViewIdx(i)} className={`rounded-md px-3 py-1 text-xs font-medium ${view === i ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{tg.name}</button>)}</div>}
          <textarea dir="auto" rows={12} value={textOf(view)} onChange={(ev) => setDrafts((d) => ({ ...d, [view]: { base: bases[view], text: ev.target.value } }))} className="mt-2 w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-700" />
          {textOf(view) !== bases[view] && <button type="button" onClick={() => setDrafts((d) => ({ ...d, [view]: undefined }))} className="text-xs text-sky-700 underline">{t("missPreviewReset")}</button>}
        </details>}
        {unsaved && <p className="flex items-start gap-1.5 text-xs text-amber-700"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{t("missSaveFirst")}</p>}
        <div className="flex flex-wrap gap-2">
          {messages.length > 0 && targets.map((tg, i) => (
            <a key={tg.name} onClick={() => send(i)} href={waLink(tg.phone, textOf(i))} target="_blank" rel="noopener noreferrer" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}><MessageCircle size={16} />{remind ? t("askRemindWA") : t("missWA")}{targets.length > 1 ? ` · ${tg.name}` : ""}</a>
          ))}
          <button type="button" disabled={!picked.length} onClick={excel} className={`${btn} border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100`}><FileSpreadsheet size={16} />{t("missExcel")}</button>
          {onSent && <button type="button" disabled={!picked.length} onClick={markSent} className={`${btn} border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}><Check size={16} />{t("askMarkSent")}</button>}
          <button type="button" disabled={!messages.length} onClick={() => copy(textOf(view))} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><Copy size={16} />{t("missCopy")}</button>
        </div>
        {messages.length > 0 && <p className="text-xs text-slate-400">{t("missWaHint")} {t("missExcelHint")}</p>}
      </div>
    </section>
  );
}
