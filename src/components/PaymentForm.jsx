import React, { useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import CustomerPicker from "./CustomerPicker";
import { Spinner } from "./Spinner";
import { CURRENCIES, money } from "../lib/utils";
import { METHODS } from "../lib/paymentsApi";
import { partyKey } from "../lib/receivables";

const base = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const Field = ({ label, children, className = "" }) => <label className={`block ${className}`}><span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>{children}</label>;

// Record (or edit) one payment.  `ledger` is used to offer the unpaid deliveries of the chosen customer + currency.
export default function PaymentForm({ initial, customers, ledger, lockParty = false, onSave, onCancel }) {
  const { t, c } = useI18n();
  const [p, setP] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const up = (k, v) => setP((x) => ({ ...x, [k]: v }));

  const account = useMemo(() => ledger.accounts.find((a) => a.party === partyKey(p) && a.currency === p.currency), [ledger, p.customerId, p.buyer, p.currency]);
  const open = (account?.rows || []).filter((r) => r.remaining > 0 || r.id === p.deliveryId);
  const owed = account ? Math.max(0, account.balance) : 0;
  const pickDelivery = (id) => {
    const r = open.find((x) => x.id === id);
    setP((x) => ({ ...x, deliveryId: id, amount: r && !x.amount ? String(r.remaining) : x.amount }));
  };
  const submit = async () => {
    if (!p.buyer.trim()) return setErr(t("pay_needCustomer"));
    if (!(Number(p.amount) > 0)) return setErr(t("pay_needAmount"));
    if (!p.paidOn) return setErr(t("pay_needDate"));
    setBusy(true); setErr("");
    try { await onSave({ ...p, amount: Number(p.amount), buyer: p.buyer.trim() }); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/60 px-4 py-4 sm:px-6">
        <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-slate-500">{t("customer")}</span>
            {lockParty ? <input className={`${base} bg-slate-100 text-slate-600`} value={p.buyer} disabled />
              : <CustomerPicker customers={customers} buyer={p.buyer} customerId={p.customerId} onChange={(v) => setP((x) => ({ ...x, ...v, deliveryId: "" }))} inputClass={base} />}
          </div>
          <Field label={t("currency")}>
            <select className={base} value={p.currency} onChange={(e) => setP((x) => ({ ...x, currency: e.target.value, deliveryId: "" }))}>{CURRENCIES.map((x) => <option key={x} value={x}>{c(x)}</option>)}</select>
          </Field>
          <Field label={t("pay_amount")}>
            <input type="number" min="0" step="any" inputMode="decimal" className={`${base} text-end text-base font-semibold tabular-nums`} value={p.amount} onChange={(e) => up("amount", e.target.value)} onWheel={(e) => e.currentTarget.blur()} placeholder="0.00" />
          </Field>
          {owed > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500 sm:col-span-2">
              {t("pay_owedNow")}: <b className="tabular-nums text-slate-800">{money(owed)} {p.currency}</b>
              <button type="button" onClick={() => up("amount", String(owed))} className="rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-700 hover:bg-sky-100">{t("pay_fillAll")}</button>
            </p>
          )}
          <Field label={t("pay_date")}><input type="date" className={base} value={p.paidOn} onChange={(e) => up("paidOn", e.target.value)} /></Field>
          <Field label={t("pay_method")}><select className={base} value={p.method} onChange={(e) => up("method", e.target.value)}>{METHODS.map((m) => <option key={m} value={m}>{t(`pay_m_${m}`)}</option>)}</select></Field>
          <Field label={t("pay_reference")}><input className={base} value={p.reference} onChange={(e) => up("reference", e.target.value)} placeholder={t("pay_referenceHint")} /></Field>
          <Field label={t("pay_applyTo")}>
            <select className={base} value={p.deliveryId} onChange={(e) => pickDelivery(e.target.value)}>
              <option value="">{t("pay_applyAuto")}</option>
              {open.map((r) => <option key={r.id} value={r.id}>{r.delivery.orderNo || "—"} · {r.delivery.date} · {money(r.remaining)} {p.currency}</option>)}
            </select>
          </Field>
          <Field label={t("notes")} className="sm:col-span-2"><textarea rows={2} className={base} value={p.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
        </section>
        <p className="text-xs text-slate-400">{t("pay_applyHint")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-white px-4 py-3 sm:px-6">
        {err && <span className="me-auto text-sm text-red-600">{err}</span>}
        <button onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
        <button onClick={submit} disabled={busy} className="flex min-w-[5.5rem] items-center justify-center rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-70">{busy ? <Spinner size={18} /> : t("save")}</button>
      </div>
    </>
  );
}
