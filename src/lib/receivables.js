// Receivables (who owes what) - pure functions, no React, no database.
//
// Money rules
//  * A delivery's amount = totals(d).total, in the delivery's own currency.  Every (customer, currency) pair is its own account.
//  * A payment may point at ONE delivery (it is applied there first).  Payments without a delivery ("on account") and any
//    excess of a payment over its delivery are applied to the OLDEST unpaid delivery of the same account (FIFO).
//  * Whatever is still left over stays as a credit on the account (balance < 0).
//  * Status per delivery:  unpaid | partial | paid   (a delivery with no price is "paid": there is nothing to collect)
//  * Aging counts the days since the delivery date, only for what is still unpaid:  0-30 | 31-60 | 61-90 | 90+
import { totals } from "./utils";

export const r2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
const EPS = 0.005;

export const partyKey = (x) => x.customerId || `b:${String(x.buyer || "").trim().toLowerCase()}`;
const dayNum = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); };
export const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
export const ageDays = (iso, asOf = todayIso()) => Math.max(0, dayNum(asOf) - dayNum(iso));

export const BUCKETS = ["b0", "b30", "b60", "b90"];   // 0-30 | 31-60 | 61-90 | 90+
export const bucketOf = (days) => (days <= 30 ? "b0" : days <= 60 ? "b30" : days <= 90 ? "b60" : "b90");
export const emptyBuckets = () => ({ b0: 0, b30: 0, b60: 0, b90: 0 });

// deliveries + payments -> { byDelivery: Map(id -> row), accounts: [account] }
//   row     = { id, amount, paid, remaining, status, age, bucket }
//   account = { key, customerId, name, currency, billed, paid, balance, credit, openCount, oldest, buckets, overdue, deliveries[], payments[] }
export function buildLedger(deliveries, payments, { asOf = todayIso(), nameOf = (d) => d.buyer } = {}) {
  const accounts = new Map();
  const acc = (key, currency, seed) => {
    const k = `${key}|${currency}`;
    if (!accounts.has(k)) accounts.set(k, { key: k, party: key, customerId: seed.customerId || null, name: seed.name, currency, billed: 0, paid: 0, balance: 0, credit: 0, openCount: 0, oldest: 0, buckets: emptyBuckets(), overdue: 0, deliveries: [], payments: [] });
    return accounts.get(k);
  };
  deliveries.forEach((d) => { acc(partyKey(d), d.currency, { customerId: d.customerId, name: nameOf(d) }).deliveries.push(d); });
  payments.forEach((p) => {
    const a = acc(partyKey(p), p.currency, { customerId: p.customerId, name: p.buyer });
    a.payments.push(p);
  });

  const byDelivery = new Map();
  accounts.forEach((a) => {
    a.deliveries.sort((x, y) => x.date.localeCompare(y.date) || (x.createdAt || "").localeCompare(y.createdAt || ""));
    a.payments.sort((x, y) => x.paidOn.localeCompare(y.paidOn) || (x.createdAt || "").localeCompare(y.createdAt || ""));
    const rows = a.deliveries.map((d) => ({ id: d.id, delivery: d, amount: r2(totals(d).total), paid: 0, remaining: 0, status: "paid", age: ageDays(d.date, asOf), bucket: "b0" }));
    const rowOf = new Map(rows.map((r) => [r.id, r]));
    rows.forEach((r) => { r.remaining = r.amount; });

    let pool = 0;
    a.payments.forEach((p) => {                       // 1) money pointed at a delivery goes there first
      const r = p.deliveryId ? rowOf.get(p.deliveryId) : null;
      if (!r) { pool = r2(pool + p.amount); return; }
      const use = Math.min(p.amount, r.remaining);
      r.paid = r2(r.paid + use); r.remaining = r2(r.remaining - use);
      pool = r2(pool + (p.amount - use));
    });
    for (const r of rows) {                           // 2) the rest (on account / excess) pays the oldest first
      if (pool <= EPS) break;
      if (r.remaining <= EPS) continue;
      const use = Math.min(pool, r.remaining);
      r.paid = r2(r.paid + use); r.remaining = r2(r.remaining - use); pool = r2(pool - use);
    }
    a.credit = pool > EPS ? pool : 0;

    rows.forEach((r) => {
      if (r.amount <= EPS) { r.status = "paid"; r.remaining = 0; }
      else if (r.remaining <= EPS) { r.status = "paid"; r.remaining = 0; }
      else r.status = r.paid > EPS ? "partial" : "unpaid";
      r.bucket = bucketOf(r.age);
      byDelivery.set(r.id, r);
      a.billed = r2(a.billed + r.amount);
      if (r.remaining > EPS) {
        a.openCount++; a.buckets[r.bucket] = r2(a.buckets[r.bucket] + r.remaining);
        a.oldest = Math.max(a.oldest, r.age);
        if (r.age > 30) a.overdue = r2(a.overdue + r.remaining);
      }
    });
    a.paid = r2(a.payments.reduce((s, p) => s + p.amount, 0));
    a.balance = r2(a.billed - a.paid);                // negative = the customer paid ahead
    a.rows = rows;
  });

  return { byDelivery, accounts: [...accounts.values()].sort((x, y) => y.balance - x.balance) };
}

// totals of many accounts, per currency  ->  [{ currency, billed, paid, balance, overdue, buckets, customers }]
export function totalsByCurrency(accounts) {
  const m = new Map();
  accounts.forEach((a) => {
    if (!m.has(a.currency)) m.set(a.currency, { currency: a.currency, billed: 0, paid: 0, balance: 0, overdue: 0, buckets: emptyBuckets(), customers: 0 });
    const t = m.get(a.currency);
    t.billed = r2(t.billed + a.billed); t.paid = r2(t.paid + a.paid); t.balance = r2(t.balance + Math.max(0, a.balance)); t.overdue = r2(t.overdue + a.overdue);
    BUCKETS.forEach((b) => { t.buckets[b] = r2(t.buckets[b] + a.buckets[b]); });
    if (a.balance > EPS) t.customers++;
  });
  return [...m.values()].sort((x, y) => y.balance - x.balance);
}

// the statement of one account: every delivery (debit) and payment (credit) in date order with a running balance
//   -> { opening, lines: [{ date, kind: "delivery"|"payment", ref, text, debit, credit, balance }], closing, totalDebit, totalCredit }
export function buildStatement(account, { from = "", to = "" } = {}) {
  const ev = [];
  account.rows.forEach((r) => ev.push({ date: r.delivery.date, order: 0, kind: "delivery", ref: r.delivery.orderNo || "", id: r.id, debit: r.amount, credit: 0, delivery: r.delivery }));
  account.payments.forEach((p) => ev.push({ date: p.paidOn, order: 1, kind: "payment", ref: p.reference || "", id: p.id, method: p.method, notes: p.notes, debit: 0, credit: p.amount, payment: p }));
  ev.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let bal = 0, opening = 0, tD = 0, tC = 0;
  const lines = [];
  ev.forEach((e) => {
    const before = from && e.date < from, after = to && e.date > to;
    if (after) return;
    bal = r2(bal + e.debit - e.credit);
    if (before) { opening = bal; return; }
    tD = r2(tD + e.debit); tC = r2(tC + e.credit);
    lines.push({ ...e, balance: bal });
  });
  return { opening, lines, closing: bal, totalDebit: tD, totalCredit: tC };
}

// all unpaid deliveries older than `minDays`, oldest first (for the overdue alert / list)
export function overdueRows(accounts, minDays = 30) {
  const out = [];
  accounts.forEach((a) => a.rows.forEach((r) => { if (r.remaining > EPS && r.age > minDays) out.push({ ...r, account: a }); }));
  return out.sort((x, y) => y.age - x.age);
}
