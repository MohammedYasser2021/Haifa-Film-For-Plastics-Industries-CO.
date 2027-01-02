import React from "react";
import { COMPANY_SHORT, COMPANY_SUB, SUPPLIER, money, dateText } from "../lib/utils";

// One A4 page of the customer statement (rendered off-screen and turned into the PDF - see lib/exportStatement.js).
// It is plain inline-styled HTML on purpose: it is drawn outside the app (no providers, no dark mode, no Tailwind needed).
export const PAGE_W = 794, PAGE_H = 1123;
export const ROWS_FIRST = 17, ROWS_NEXT = 30;

const TX = {
  ar: { title: "كشف حساب", customer: "العميل", currency: "العملة", period: "الفترة", asOf: "حتى تاريخ", all: "كل التواريخ", date: "التاريخ", doc: "المستند", ref: "المرجع", desc: "البيان", debit: "المُسلَّم (مدين)", credit: "المدفوع (دائن)", balance: "الرصيد", opening: "رصيد مرحّل", delivery: "تسليم", payment: "دفعة", closing: "الرصيد المستحق", totals: "الإجماليات", page: "صفحة", of: "من", aging: "أعمار التسليمات غير المدفوعة", b0: "0–30 يوم", b30: "31–60 يوم", b60: "61–90 يوم", b90: "أكتر من 90", credit_note: "رصيد لصالحكم", thanks: "برجاء سداد الرصيد المستحق. لو فيه أي اختلاف كلمونا.", rolls: "رول", m2: "م²", cash: "نقدي", transfer: "تحويل بنكي", cheque: "شيك", other: "أخرى" },
  en: { title: "Statement of Account", customer: "Customer", currency: "Currency", period: "Period", asOf: "As of", all: "All dates", date: "Date", doc: "Document", ref: "Reference", desc: "Description", debit: "Delivered (debit)", credit: "Paid (credit)", balance: "Balance",
    opening: "Balance brought forward", delivery: "Delivery", payment: "Payment", closing: "Balance due", totals: "Totals", page: "Page", of: "of", aging: "Aging of unpaid deliveries", b0: "0–30 days", b30: "31–60 days", b60: "61–90 days", b90: "Over 90",
    credit_note: "Credit in your favour", thanks: "Please settle the balance due. If you find any difference, contact us.", rolls: "rolls", m2: "m²", cash: "Cash", transfer: "Bank transfer", cheque: "Cheque", other: "Other" },
  zh: { title: "客户对账单", customer: "客户", currency: "货币", period: "期间", asOf: "截至", all: "全部日期", date: "日期", doc: "单据", ref: "参考号", desc: "说明", debit: "发货金额（借）", credit: "已收款（贷）", balance: "余额",
    opening: "期初余额", delivery: "发货", payment: "收款", closing: "应收余额", totals: "合计", page: "第", of: "/", aging: "未付发货账龄", b0: "0–30 天", b30: "31–60 天", b60: "61–90 天", b90: "90 天以上",
    credit_note: "客户预付余额", thanks: "请按应收余额付款。如有差异，请与我们联系。", rolls: "卷", m2: "平方米", cash: "现金", transfer: "转账", cheque: "支票", other: "其他" },
};
const FONT = '"Microsoft YaHei","微软雅黑","Noto Sans SC","Segoe UI",Arial,sans-serif';
const th = { background: "#1e293b", color: "#fff", padding: "7px 6px", fontSize: 11, fontWeight: 700, border: "1px solid #1e293b", textAlign: "center" };
const td = (extra = {}) => ({ padding: "6px 6px", fontSize: 11.5, border: "1px solid #cbd5e1", verticalAlign: "middle", ...extra });

export default function StatementPage({ lang = "en", party, currency, from, to, asOf, rows, showOpening, opening, isFirst, isLast, closing, totalDebit, totalCredit, buckets, pageNo, pageCount }) {
  const s = TX[lang] || TX.en;
  const m = (v) => money(v);
  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} style={{ width: PAGE_W, height: PAGE_H, background: "#fff", color: "#0f172a", fontFamily: FONT, padding: "40px 44px", boxSizing: "border-box", position: "relative" }}>
      {isFirst && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "3px solid #f59e0b", paddingBottom: 12 }}>
            <div><div style={{ fontSize: 22, fontWeight: 800 }}>{COMPANY_SHORT}</div><div style={{ fontSize: 11, color: "#64748b" }}>{COMPANY_SUB}</div><div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{SUPPLIER}</div></div>
            <div style={{ textAlign: "end" }}><div style={{ fontSize: 20, fontWeight: 800, color: "#0369a1" }}>{s.title}</div><div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>{s.asOf}: {dateText(asOf, lang)}</div></div>
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 14 }}>
            <tbody>
              <tr><td style={{ ...td({ background: "#f1f5f9", fontWeight: 700, width: 110 }) }}>{s.customer}</td><td style={td({ fontWeight: 700, fontSize: 13 })}>{party}</td><td style={td({ background: "#f1f5f9", fontWeight: 700, width: 90 })}>{s.currency}</td><td style={td({ fontWeight: 700, width: 70, textAlign: "center" })}>{currency}</td></tr>
              <tr><td style={td({ background: "#f1f5f9", fontWeight: 700 })}>{s.period}</td><td colSpan={3} style={td()}>{from || to ? `${from ? dateText(from, lang) : "…"}  →  ${to ? dateText(to, lang) : dateText(asOf, lang)}` : s.all}</td></tr>
            </tbody>
          </table>
        </>
      )}
      {!isFirst && <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid #f59e0b", paddingBottom: 6, marginBottom: 6, fontSize: 11, color: "#475569" }}><b>{party} · {currency}</b><span>{s.title}</span></div>}

      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 14, tableLayout: "fixed" }}>
        <colgroup><col style={{ width: 82 }} /><col style={{ width: 62 }} /><col /><col style={{ width: 98 }} /><col style={{ width: 98 }} /><col style={{ width: 104 }} /></colgroup>
        <thead><tr><th style={th}>{s.date}</th><th style={th}>{s.doc}</th><th style={th}>{s.ref} / {s.desc}</th><th style={th}>{s.debit}</th><th style={th}>{s.credit}</th><th style={th}>{s.balance}</th></tr></thead>
        <tbody>
          {showOpening && <tr style={{ background: "#f8fafc" }}><td style={td()} colSpan={5}><b>{s.opening}</b></td><td style={td({ textAlign: "end", fontWeight: 700 })}>{m(opening)}</td></tr>}
          {rows.map((r, i) => (
            <tr key={i} style={{ background: i % 2 ? "#f8fafc" : "#fff" }}>
              <td style={td({ textAlign: "center", whiteSpace: "nowrap" })}>{r.date}</td>
              <td style={td({ textAlign: "center", color: r.kind === "payment" ? "#047857" : "#0369a1", fontWeight: 600 })}>{r.kind === "payment" ? s.payment : s.delivery}</td>
              <td style={td({ wordBreak: "break-word" })}>{r.text}</td>
              <td style={td({ textAlign: "end", fontVariantNumeric: "tabular-nums" })}>{r.debit ? m(r.debit) : ""}</td>
              <td style={td({ textAlign: "end", fontVariantNumeric: "tabular-nums", color: "#047857" })}>{r.credit ? m(r.credit) : ""}</td>
              <td style={td({ textAlign: "end", fontVariantNumeric: "tabular-nums", fontWeight: 700 })}>{m(r.balance)}</td>
            </tr>
          ))}
        </tbody>
        {isLast && (
          <tfoot>
            <tr style={{ background: "#e2e8f0" }}><td colSpan={3} style={td({ fontWeight: 800 })}>{s.totals}</td><td style={td({ textAlign: "end", fontWeight: 800 })}>{m(totalDebit)}</td><td style={td({ textAlign: "end", fontWeight: 800 })}>{m(totalCredit)}</td><td style={td()} /></tr>
            <tr style={{ background: closing > 0.005 ? "#fee2e2" : "#dcfce7" }}><td colSpan={5} style={td({ fontWeight: 800, fontSize: 13 })}>{closing < -0.005 ? s.credit_note : s.closing}</td><td style={td({ textAlign: "end", fontWeight: 800, fontSize: 13 })}>{m(Math.abs(closing))} {currency}</td></tr>
          </tfoot>
        )}
      </table>

      {isLast && buckets && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>{s.aging}</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>{["b0", "b30", "b60", "b90"].map((k) => <th key={k} style={th}>{s[k]}</th>)}</tr></thead>
            <tbody><tr>{["b0", "b30", "b60", "b90"].map((k) => <td key={k} style={td({ textAlign: "center", fontWeight: 700, color: k === "b90" && buckets[k] > 0 ? "#b91c1c" : "#0f172a" })}>{m(buckets[k])}</td>)}</tr></tbody>
          </table>
          <p style={{ fontSize: 11, color: "#64748b", marginTop: 10 }}>{s.thanks}</p>
        </div>
      )}
      <div style={{ position: "absolute", bottom: 22, left: 44, right: 44, display: "flex", justifyContent: "space-between", fontSize: 10, color: "#94a3b8" }}><span>{COMPANY_SHORT} {COMPANY_SUB}</span><span>{s.page} {pageNo} {s.of} {pageCount}</span></div>
    </div>
  );
}
