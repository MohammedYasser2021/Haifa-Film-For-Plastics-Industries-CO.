import React, { useMemo, useState } from "react";
import { Wallet, AlertTriangle, Users, HandCoins, Plus, Download, FileText, Send, Trash2, Pencil, Search, Inbox } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import Modal from "./Modal";
import PaymentForm from "./PaymentForm";
import PayBadge from "./PayBadge";
import { money } from "../lib/utils";
import { totalsByCurrency, buildStatement, overdueRows, BUCKETS } from "../lib/receivables";
import { emptyPayment, savePayment, deletePayment } from "../lib/paymentsApi";
import { statementPdf, downloadBlob, shareStatement } from "../lib/exportStatement";
import { exportTable } from "../lib/exportReport";
import { AGING_COLOR } from "./ChartKit";

const card = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";
const th = "px-4 py-3 text-start text-xs font-semibold uppercase tracking-wide text-slate-500";
const chip = (on) => `shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition ${on ? "bg-sky-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`;
const bucketText = { b0: "0–30", b30: "31–60", b60: "61–90", b90: "90+" };

export default function PaymentsPage({ customers, payments, ledger, role, missing, onChanged }) {
  const { t, lang, c } = useI18n();
  const { success, error, confirm } = useFeedback();
  const [tab, setTab] = useState("balances");
  const [cur, setCur] = useState("");
  const [q, setQ] = useState("");
  const [minAge, setMinAge] = useState(30);
  const [open, setOpen] = useState(null);          // account key shown in the statement window
  const [form, setForm] = useState(null);          // { payment, isNew, lockParty }
  const canManage = ["owner", "admin"].includes(role);

  const currencies = useMemo(() => [...new Set(ledger.accounts.map((a) => a.currency))], [ledger]);
  const curSel = currencies.includes(cur) ? cur : "";   // "" = every currency
  const accounts = ledger.accounts.filter((a) => (!curSel || a.currency === curSel) && (!q.trim() || a.name.toLowerCase().includes(q.trim().toLowerCase())));
  const owing = accounts.filter((a) => a.balance > 0.005);
  const totals = totalsByCurrency(ledger.accounts.filter((a) => !curSel || a.currency === curSel));
  const overdue = overdueRows(accounts, minAge);
  const account = ledger.accounts.find((a) => a.key === open) || null;

  const thisMonth = new Date().toISOString().slice(0, 7);
  const collected = payments.filter((p) => p.paidOn.startsWith(thisMonth) && (!curSel || p.currency === curSel)).reduce((m, p) => m.set(p.currency, (m.get(p.currency) || 0) + p.amount), new Map());

  const startPay = (seed = {}, lockParty = false) => setForm({ payment: emptyPayment(seed), isNew: true, lockParty });
  const payFor = (a, deliveryId = "") => { const r = a.rows.find((x) => x.id === deliveryId); startPay({ customerId: a.customerId, buyer: a.name, currency: a.currency, deliveryId, amount: r ? String(r.remaining) : a.balance > 0 ? String(a.balance) : "" }, true); };
  const savePay = async (p) => {
    try { await savePayment(p, form.isNew); await onChanged(); setForm(null); success(t("pay_saved")); }
    catch (e) { error(e.message === "DENIED" ? t("pay_onlyAdmin") : t("saveError")); }
  };
  const removePay = async (p) => {
    if (!(await confirm({ title: t("pay_deleteTitle"), message: `${p.buyer}  ${money(p.amount)} ${p.currency}  ${p.paidOn}`, confirmText: t("yesDelete"), danger: true }))) return;
    try { await deletePayment(p.id); await onChanged(); success(t("deletedOk")); } catch (e) { error(e.message === "DENIED" ? t("pay_onlyAdmin") : t("saveError")); }
  };

  const [busy, setBusy] = useState("");
  const makePdf = async (a, mode) => {
    setBusy(mode);
    try {
      const { blob, filename } = await statementPdf(a, { lang });
      if (mode === "share") { const r = await shareStatement(blob, filename, `${t("pay_statement")} - ${a.name}`); if (r === "downloaded") success(t("downloaded")); }
      else { downloadBlob(blob, filename); success(t("downloaded")); }
    } catch { error(t("exportError")); }
    setBusy("");
  };
  const exportBalances = () => exportTable({
    filename: `balances-${curSel || "all"}.xlsx`, title: t("pay_balances"), currency: curSel,
    headers: [t("customer"), t("currency"), t("pay_billed"), t("pay_paid"), t("pay_balance"), ...BUCKETS.map((b) => `${bucketText[b]} ${t("pay_days")}`), t("pay_oldest")],
    rows: owing.map((a) => [a.name, a.currency, a.billed, a.paid, a.balance, ...BUCKETS.map((b) => a.buckets[b]), a.oldest]),
    kinds: ["text", "text", "money", "money", "money", "money", "money", "money", "money", "int"], sumCols: [],
  });
  const exportOverdue = () => exportTable({
    filename: `overdue-${minAge}d.xlsx`, title: `${t("pay_overdue")} > ${minAge} ${t("pay_days")}`, currency: curSel,
    headers: [t("customer"), t("orderNo"), t("date"), t("pay_age"), t("currency"), t("pay_remaining")],
    rows: overdue.map((r) => [r.account.name, r.delivery.orderNo, r.delivery.date, r.age, r.account.currency, r.remaining]),
    kinds: ["text", "text", "text", "int", "text", "money"], sumCols: [],
  });

  if (missing) return <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{t("pay_setup")}</div>;

  const Summary = ({ Icon, tone, title, children }) => (
    <div className="flex min-w-0 items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className={`shrink-0 rounded-xl p-2.5 ${tone}`}><Icon size={20} /></div>
      <div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{title}</p>{children}</div>
    </div>
  );
  const amounts = (rows, get, cls = "text-slate-900") => rows.length ? rows.map((r) => <p key={r.currency} className={`text-lg font-semibold leading-tight [overflow-wrap:anywhere] sm:text-xl ${cls}`}>{money(get(r))} <span className="text-sm font-medium text-slate-500">{r.currency}</span></p>) : <p className="text-xl font-semibold text-slate-300">—</p>;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Summary Icon={Wallet} tone="bg-sky-50 text-sky-600" title={t("pay_outstanding")}>{amounts(totals.filter((x) => x.balance > 0), (r) => r.balance)}</Summary>
        <Summary Icon={AlertTriangle} tone="bg-red-50 text-red-600" title={`${t("pay_overdue")} (> 30 ${t("pay_days")})`}>{amounts(totals.filter((x) => x.overdue > 0), (r) => r.overdue, "text-red-600")}</Summary>
        <Summary Icon={Users} tone="bg-amber-50 text-amber-600" title={t("pay_customersOwing")}><p className="text-xl font-semibold text-slate-900">{owing.length}</p></Summary>
        <Summary Icon={HandCoins} tone="bg-emerald-50 text-emerald-600" title={t("pay_collectedMonth")}>{collected.size ? [...collected.entries()].map(([k, v]) => <p key={k} className="text-lg font-semibold text-slate-900 sm:text-xl">{money(v)} <span className="text-sm font-medium text-slate-500">{k}</span></p>) : <p className="text-xl font-semibold text-slate-300">—</p>}</Summary>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {BUCKETS.map((b) => (
          <button key={b} onClick={() => { setTab("aging"); setMinAge(b === "b0" ? 0 : b === "b30" ? 30 : b === "b60" ? 60 : 90); }} className="rounded-xl border border-slate-200 border-s-4 bg-white p-3 text-start shadow-sm transition hover:bg-slate-50" style={{ borderInlineStartColor: AGING_COLOR[b] }}>
            <p className="text-xs text-slate-500">{bucketText[b]} {t("pay_days")}</p>
            {totals.length ? totals.map((r) => <p key={r.currency} className="text-sm font-semibold tabular-nums text-slate-900">{money(r.buckets[b])} <span className="text-xs font-normal text-slate-400">{r.currency}</span></p>) : <p className="text-sm text-slate-300">—</p>}
          </button>
        ))}
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3 sm:p-4">
          <div className="flex w-full rounded-lg bg-slate-100 p-1 text-sm sm:w-auto">
            {[["balances", "pay_balances"], ["aging", "pay_agingTab"], ["log", "pay_log"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-md px-3 py-2 font-medium sm:flex-none ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{t(l)}</button>)}
          </div>
          <div className="relative min-w-[10rem] flex-1 sm:max-w-xs"><Search size={15} className="pointer-events-none absolute start-3 top-3 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("pay_searchCustomer")} className="w-full rounded-lg border border-slate-200 bg-white py-2 ps-9 pe-3 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" /></div>
          {currencies.length > 1 && <select value={curSel} onChange={(e) => setCur(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"><option value="">{t("all")} {t("currency")}</option>{currencies.map((x) => <option key={x} value={x}>{c(x)}</option>)}</select>}
          <button onClick={() => startPay()} className="ms-auto flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"><Plus size={16} />{t("pay_add")}</button>
        </div>

        {tab === "balances" && (
          owing.length === 0 ? <Empty text={t("pay_noBalances")} /> : (
            <>
              <div className="flex justify-end px-4 pt-3"><button onClick={exportBalances} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"><Download size={15} />{t("exportReport")}</button></div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80"><tr><th className={th}>{t("customer")}</th><th className={th}>{t("pay_billed")}</th><th className={th}>{t("pay_paid")}</th><th className={th}>{t("pay_balance")}</th>{BUCKETS.map((b) => <th key={b} className={th}>{bucketText[b]}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {owing.map((a) => (
                      <tr key={a.key} onClick={() => setOpen(a.key)} className="cursor-pointer transition hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-medium text-sky-700">{a.name}<span className="ms-2 text-xs font-normal text-slate-400">{a.currency}</span></td>
                        <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-600">{money(a.billed)}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-600">{money(a.paid)}</td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-bold tabular-nums text-slate-900">{money(a.balance)}</td>
                        {BUCKETS.map((b) => <td key={b} className={`whitespace-nowrap px-4 py-3.5 tabular-nums ${a.buckets[b] ? (b === "b90" ? "font-semibold text-red-600" : "text-slate-800") : "text-slate-300"}`}>{a.buckets[b] ? money(a.buckets[b]) : "—"}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        )}

        {tab === "aging" && (
          <>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              {[[0, `> 0`], [30, "> 30"], [60, "> 60"], [90, "> 90"]].map(([v, l]) => <button key={v} className={chip(minAge === v)} onClick={() => setMinAge(v)}>{l} {t("pay_days")}</button>)}
              <button onClick={exportOverdue} className="ms-auto flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50"><Download size={15} />{t("exportReport")}</button>
            </div>
            {overdue.length === 0 ? <Empty text={t("pay_noOverdue")} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80"><tr><th className={th}>{t("customer")}</th><th className={th}>{t("orderNo")}</th><th className={th}>{t("date")}</th><th className={th}>{t("pay_age")}</th><th className={th}>{t("pay_remaining")}</th><th className={th} /></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {overdue.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900"><button onClick={() => setOpen(r.account.key)} className="text-sky-700 hover:underline">{r.account.name}</button></td>
                        <td className="px-4 py-3"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">{r.delivery.orderNo || "—"}</span></td>
                        <td className="px-4 py-3 text-slate-600">{r.delivery.date}</td>
                        <td className="px-4 py-3"><span className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white" style={{ background: AGING_COLOR[r.bucket] }}>{r.age} {t("pay_days")}</span></td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-slate-900">{money(r.remaining)} {r.account.currency}</td>
                        <td className="px-4 py-3 text-end"><button onClick={() => payFor(r.account, r.id)} className="rounded-lg border border-emerald-200 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50">{t("pay_record")}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === "log" && (
          (() => {
            const rows = payments.filter((p) => (!curSel || p.currency === curSel) && (!q.trim() || p.buyer.toLowerCase().includes(q.trim().toLowerCase())));
            return rows.length === 0 ? <Empty text={t("pay_noPayments")} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80"><tr><th className={th}>{t("pay_date")}</th><th className={th}>{t("customer")}</th><th className={th}>{t("pay_amount")}</th><th className={th}>{t("pay_method")}</th><th className={th}>{t("pay_reference")}</th>{canManage && <th className={th} />}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 300).map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{p.paidOn}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{p.buyer}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-emerald-700">{money(p.amount)} {p.currency}</td>
                        <td className="px-4 py-3 text-slate-600">{t(`pay_m_${p.method}`)}</td>
                        <td className="px-4 py-3 text-slate-500">{p.reference || "—"}</td>
                        {canManage && <td className="whitespace-nowrap px-3 py-2 text-end">
                          <button title={t("edit")} onClick={() => setForm({ payment: p, isNew: false, lockParty: false })} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-600"><Pencil size={16} /></button>
                          <button title={t("delete")} onClick={() => removePay(p)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        )}
      </div>

      {/* ---------- statement of one customer ---------- */}
      {account && !form && (() => {
        const st = buildStatement(account);
        return (
          <Modal size="max-w-4xl" title={account.name} subtitle={`${t("pay_statement")} · ${account.currency}`} onClose={() => setOpen(null)}>
            <div className="min-h-0 flex-1 space-y-4 overflow-auto bg-slate-50/60 p-4 sm:p-6">
              <div className="grid grid-cols-3 gap-3">
                {[["pay_billed", account.billed, ""], ["pay_paid", account.paid, "text-emerald-700"], [account.balance < 0 ? "pay_credit" : "pay_balance", Math.abs(account.balance), account.balance > 0.005 ? "text-red-600" : "text-emerald-700"]].map(([k, v, cls]) => (
                  <div key={k} className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">{t(k)}</p><p className={`mt-0.5 text-base font-bold tabular-nums sm:text-lg ${cls || "text-slate-900"}`}>{money(v)}</p></div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {BUCKETS.map((b) => <span key={b} className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: account.buckets[b] ? AGING_COLOR[b] : "#94a3b8", opacity: account.buckets[b] ? 1 : 0.45 }}>{bucketText[b]}: {money(account.buckets[b])}</span>)}
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/80"><tr><th className={th}>{t("date")}</th><th className={th}>{t("pay_doc")}</th><th className={th}>{t("pay_debit")}</th><th className={th}>{t("pay_credit")}</th><th className={th}>{t("pay_balance")}</th><th className={th}>{t("pay_status")}</th><th className={th} /></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...st.lines].reverse().map((l) => (
                      <tr key={`${l.kind}${l.id}`}>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{l.date}</td>
                        <td className="px-4 py-2.5">{l.kind === "delivery" ? <span className="font-mono text-xs text-slate-700">{l.ref || t("pay_delivery")}</span> : <span className="text-emerald-700">{t(`pay_m_${l.method}`)}{l.ref ? ` · ${l.ref}` : ""}</span>}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-800">{l.debit ? money(l.debit) : ""}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-emerald-700">{l.credit ? money(l.credit) : ""}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-semibold tabular-nums text-slate-900">{money(l.balance)}</td>
                        <td className="px-4 py-2.5">{l.kind === "delivery" ? <PayBadge row={account.rows.find((r) => r.id === l.id)} currency={account.currency} showRemaining={false} /> : null}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-end">
                          {l.kind === "delivery" && account.rows.find((r) => r.id === l.id)?.remaining > 0 && <button onClick={() => payFor(account, l.id)} className="rounded-lg border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50">{t("pay_record")}</button>}
                          {l.kind === "payment" && canManage && <>
                            <button title={t("edit")} onClick={() => setForm({ payment: l.payment, isNew: false, lockParty: false })} className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"><Pencil size={15} /></button>
                            <button title={t("delete")} onClick={() => removePay(l.payment)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                          </>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-4 py-3 sm:px-6">
              <button onClick={() => payFor(account)} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"><Plus size={16} />{t("pay_add")}</button>
              <button disabled={!!busy} onClick={() => makePdf(account, "pdf")} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><FileText size={16} />{busy === "pdf" ? "…" : t("pay_statementPdf")}</button>
              <button disabled={!!busy} onClick={() => makePdf(account, "share")} className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60"><Send size={16} />{busy === "share" ? "…" : t("pay_sendStatement")}</button>
            </div>
          </Modal>
        );
      })()}

      {form && (
        <Modal size="max-w-2xl" title={form.isNew ? t("pay_add") : t("pay_edit")} subtitle={form.payment.buyer} onClose={() => setForm(null)}>
          <PaymentForm initial={form.payment} customers={customers} ledger={ledger} lockParty={form.lockParty || !form.isNew} onSave={savePay} onCancel={() => setForm(null)} />
        </Modal>
      )}
    </div>
  );
}

function Empty({ text }) { return <div className="flex flex-col items-center gap-2 p-14 text-slate-400"><Inbox size={36} /><p className="text-sm">{text}</p></div>; }
