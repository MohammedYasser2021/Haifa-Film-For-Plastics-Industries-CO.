import React, { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, AreaChart, Area, BarChart as RBarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Cell, Legend } from "recharts";
import { TrendingUp, TrendingDown, Wind, Printer, Paintbrush, AlertTriangle, ChevronRight, Crown } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { totals, money, fmt } from "../lib/utils";
import { agg } from "../lib/reports";
import { STAGE_KEYS, STAGES, summarize, fmtN } from "../lib/production";
import { fetchEntries } from "../lib/productionApi";
import { totalsByCurrency, overdueRows, todayIso, BUCKETS } from "../lib/receivables";
import { ChartBox, Tip, COLORS, STAGE_COLOR, AGING_COLOR, axisProps, gridProps, compact } from "./ChartKit";

const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const sel = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const ICON = { blow: Wind, print: Printer, coat: Paintbrush };
const TONE = { sky: "bg-sky-50 text-sky-600", amber: "bg-amber-50 text-amber-600", emerald: "bg-emerald-50 text-emerald-600" };
const monthKey = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
const pct = (now, prev) => (prev > 0 ? ((now - prev) / prev) * 100 : null);

function Delta({ value, className = "" }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className={`text-xs text-slate-400 ${className}`}>—</span>;
  const up = value >= 0;
  return <span className={`inline-flex items-center gap-1 text-xs font-semibold ${up ? "text-emerald-600" : "text-red-600"} ${className}`}>{up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}{Math.abs(value).toFixed(1)}%</span>;
}

export default function Dashboard({ list, ledger, label, onGo }) {
  const { t, lang, m } = useI18n();
  const [entries, setEntries] = useState(null);       // null = loading, [] = none / no access
  const [curSel, setCur] = useState("");
  const [topPeriod, setTopPeriod] = useState("month");

  useEffect(() => {
    let live = true;
    const load = () => fetchEntries().then((e) => live && setEntries(e)).catch(() => live && setEntries([]));
    load();
    window.addEventListener("focus", load);
    return () => { live = false; window.removeEventListener("focus", load); };
  }, []);

  const today = todayIso();
  const now = new Date();
  const y = now.getFullYear(), mo = now.getMonth() + 1, dayNo = now.getDate();
  const thisKey = monthKey(y, mo);
  const prevDate = new Date(y, mo - 2, 1);
  const prevKey = monthKey(prevDate.getFullYear(), prevDate.getMonth() + 1);
  const prevDays = new Date(prevDate.getFullYear(), prevDate.getMonth() + 1, 0).getDate();

  // the currency with the most sales this year is the default
  const currencies = useMemo(() => {
    const s = new Map();
    list.forEach((d) => s.set(d.currency, (s.get(d.currency) || 0) + totals(d).total));
    return [...s.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [list]);
  const cur = currencies.includes(curSel) ? curSel : currencies[0] || "EGP";

  // ----- sales: this month vs last month -----
  const sales = useMemo(() => {
    const inM = (k) => list.filter((d) => d.date.startsWith(k));
    const a = agg(inM(thisKey), cur), b = agg(inM(prevKey), cur);
    const sameDays = agg(inM(prevKey).filter((d) => +d.date.slice(8, 10) <= dayNo), cur);   // last month, only the days that have passed in this one
    // cumulative amount per day of month (both months drawn on the same x axis)
    const daily = (k, last) => { const arr = Array(last).fill(0); inM(k).forEach((d) => { if (d.currency === cur) arr[+d.date.slice(8, 10) - 1] += totals(d).total; }); let s = 0; return arr.map((v) => (s += v)); };
    const tm = daily(thisKey, 31), lm = daily(prevKey, prevDays);
    const lastDay = new Date(y, mo, 0).getDate();
    const curve = Array.from({ length: Math.max(lastDay, prevDays) }, (_, i) => ({ day: i + 1, now: i + 1 <= dayNo && i < lastDay ? tm[i] : undefined, prev: i < prevDays ? lm[i] : undefined }));
    const trend = Array.from({ length: 12 }, (_, i) => { const d = new Date(y, mo - 1 - (11 - i), 1); const k = monthKey(d.getFullYear(), d.getMonth() + 1); return { key: k, label: m(d.getMonth() + 1), amount: agg(inM(k), cur).amount, sqm: agg(inM(k), cur).sqm }; });
    return { a, b, sameDays, curve, trend };
  }, [list, cur, thisKey, prevKey, dayNo, prevDays, m, y, mo]);

  // ----- top 5 customers -----
  const top = useMemo(() => {
    const from = topPeriod === "month" ? thisKey : topPeriod === "year" ? String(y) : "";
    const map = new Map();
    list.filter((d) => d.currency === cur && d.date.startsWith(from)).forEach((d) => {
      const k = d.customerId || `b:${d.buyer.trim().toLowerCase()}`;
      if (!map.has(k)) map.set(k, { name: label(d), value: 0 });
      map.get(k).value += totals(d).total;
    });
    return [...map.values()].filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [list, cur, topPeriod, thisKey, y, label]);

  // ----- production today + last 14 days (output meters of each stage) -----
  const prod = useMemo(() => {
    if (!entries) return null;
    const todayBy = {};
    STAGE_KEYS.forEach((k) => { const s = summarize(k, entries.filter((e) => e.stage === k && e.date === today)); todayBy[k] = { s, has: entries.some((e) => e.stage === k && e.date === today) }; });
    const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(y, mo - 1, dayNo - 13 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
    const series = days.map((day) => { const row = { day: day.slice(5) }; STAGE_KEYS.forEach((k) => { row[k] = STAGES[k].stats[2][1](summarize(k, entries.filter((e) => e.stage === k && e.date === day))); }); return row; });
    return { todayBy, series };
  }, [entries, today, y, mo, dayNo]);

  // ----- receivables -----
  const rec = useMemo(() => {
    const accs = ledger.accounts.filter((a) => a.currency === cur);
    const tot = totalsByCurrency(accs)[0] || { balance: 0, overdue: 0, buckets: { b0: 0, b30: 0, b60: 0, b90: 0 }, customers: 0 };
    return { tot, rows: overdueRows(accs, 30).slice(0, 5) };
  }, [ledger, cur]);
  const agingData = BUCKETS.map((b) => ({ key: b, label: { b0: "0–30", b30: "31–60", b60: "61–90", b90: "90+" }[b], value: rec.tot.buckets[b] }));

  const monthName = `${m(mo)} ${y}`;
  const Money = ({ v, big }) => <span className={`font-bold tabular-nums text-slate-900 ${big ? "text-2xl sm:text-3xl" : "text-lg"}`}>{money(v)} <span className="text-sm font-medium text-slate-500">{cur}</span></span>;

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{t("dash_today")}: <b className="text-slate-800">{today}</b></p>
        {currencies.length > 1 && <select className={sel} value={cur} onChange={(e) => setCur(e.target.value)}>{currencies.map((x) => <option key={x} value={x}>{t("currency")}: {x}</option>)}</select>}
      </div>

      {/* ---------- headline numbers ---------- */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
        <div className={`${card} lg:col-span-2`}>
          <p className="text-xs font-medium text-slate-500">{t("dash_salesMonth")} · {monthName}</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1"><Money v={sales.a.amount} big /><Delta value={pct(sales.a.amount, sales.sameDays.amount)} /></div>
          <div className="mt-3 grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <div><p>{t("dash_lastMonth")}</p><p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{money(sales.b.amount)}</p></div>
            <div><p>{t("dash_sameDays")}</p><p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{money(sales.sameDays.amount)}</p></div>
            <div><p>{t("sqm")}</p><p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums text-slate-800">{fmt(sales.a.sqm)} <Delta value={pct(sales.a.sqm, sales.sameDays.sqm)} /></p></div>
          </div>
        </div>
        <button onClick={() => onGo("payments")} className={`${card} text-start transition hover:bg-slate-50`}>
          <p className="text-xs font-medium text-slate-500">{t("pay_outstanding")}</p>
          <div className="mt-1"><Money v={rec.tot.balance} /></div>
          <p className="mt-2 text-xs text-slate-500">{rec.tot.customers} {t("pay_customersOwing")}</p>
        </button>
        <button onClick={() => onGo("payments")} className={`${card} text-start transition hover:bg-slate-50 ${rec.tot.overdue > 0 ? "!border-red-200" : ""}`}>
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">{rec.tot.overdue > 0 && <AlertTriangle size={14} className="text-red-500" />}{t("pay_overdue")} (&gt; 30 {t("pay_days")})</p>
          <div className="mt-1"><span className={`text-lg font-bold tabular-nums ${rec.tot.overdue > 0 ? "text-red-600" : "text-slate-900"}`}>{money(rec.tot.overdue)} <span className="text-sm font-medium text-slate-500">{cur}</span></span></div>
          <p className="mt-2 text-xs text-slate-500">{rec.rows.length ? `${rec.rows.length}+ ${t("dash_deliveries")}` : t("pay_noOverdue")}</p>
        </button>
      </div>

      {/* ---------- production today ---------- */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {STAGE_KEYS.map((k) => {
          const st = STAGES[k], Icon = ICON[k];
          const td = prod?.todayBy[k];
          const [lab1, get1] = st.stats[1], [lab2, get2] = st.stats[2];
          return (
            <button key={k} onClick={() => onGo("production")} className={`${card} border-t-4 text-start transition hover:bg-slate-50`} style={{ borderTopColor: STAGE_COLOR[k] }}>
              <div className="flex items-center gap-2"><span className={`rounded-lg p-1.5 ${TONE[st.tone]}`}><Icon size={16} /></span><p className="text-sm font-semibold text-slate-800">{t(`p_${k}`)}</p><span className="ms-auto text-xs text-slate-400">{t("dash_todayProd")}</span></div>
              {!prod ? <p className="mt-3 text-sm text-slate-300">…</p> : !td.has ? <p className="mt-3 text-sm text-slate-400">{t("dash_noEntryToday")}</p> : (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div><p className="text-xs text-slate-500">{t(lab1)}</p><p className="text-xl font-bold tabular-nums text-slate-900">{fmtN(get1(td.s))}</p></div>
                  <div><p className="text-xs text-slate-500">{t(lab2)}</p><p className="text-xl font-bold tabular-nums text-slate-900">{fmtN(get2(td.s))}</p></div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* ---------- sales charts ---------- */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 sm:gap-4">
        <div className={card}>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("dash_monthVsLast")} <span className="font-normal text-slate-400">({cur})</span></h3>
          <ChartBox height={250}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sales.curve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="day" {...axisProps} interval={4} />
                <YAxis {...axisProps} width={44} tickFormatter={(v) => compact.format(v)} />
                <Tooltip content={<Tip fmt={(v) => money(v)} labelFmt={(l) => `${t("dash_day")} ${l}`} />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="prev" name={`${m(prevDate.getMonth() + 1)}`} stroke={COLORS.slate} strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls isAnimationActive={false} />
                <Line type="monotone" dataKey="now" name={`${m(mo)}`} stroke={COLORS.sky} strokeWidth={3} dot={false} connectNulls={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartBox>
        </div>
        <div className={card}>
          <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("dash_last12")} <span className="font-normal text-slate-400">({cur})</span></h3>
          <ChartBox height={250}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sales.trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs><linearGradient id="gSales" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor={COLORS.indigo} stopOpacity={0.45} /><stop offset="95%" stopColor={COLORS.indigo} stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} interval={0} />
                <YAxis {...axisProps} width={44} tickFormatter={(v) => compact.format(v)} />
                <Tooltip content={<Tip fmt={(v) => money(v)} />} />
                <Area type="monotone" dataKey="amount" name={t("total")} stroke={COLORS.indigo} strokeWidth={2.5} fill="url(#gSales)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </ChartBox>
        </div>
      </div>

      {/* ---------- top customers + aging ---------- */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 sm:gap-4">
        <div className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Crown size={16} className="text-amber-500" />{t("dash_top5")} <span className="font-normal text-slate-400">({cur})</span></h3>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">{[["month", "thisMonth"], ["year", "thisYear"], ["all", "allTime"]].map(([k, l]) => <button key={k} onClick={() => setTopPeriod(k)} className={`rounded-md px-2.5 py-1 font-medium ${topPeriod === k ? "bg-white shadow-sm" : "text-slate-500"}`}>{t(l)}</button>)}</div>
          </div>
          {top.length === 0 ? <p className="py-16 text-center text-sm text-slate-400">{t("noData")}</p> : (
            <ChartBox height={Math.max(200, top.length * 48)}>
              <ResponsiveContainer width="100%" height="100%">
                <RBarChart data={top} layout="vertical" margin={{ top: 0, right: 56, left: 0, bottom: 0 }}>
                  <CartesianGrid {...gridProps} horizontal={false} vertical />
                  <XAxis type="number" {...axisProps} tickFormatter={(v) => compact.format(v)} />
                  <YAxis type="category" dataKey="name" width={110} {...axisProps} tickFormatter={(v) => (String(v).length > 16 ? `${String(v).slice(0, 15)}…` : v)} />
                  <Tooltip cursor={{ fill: "currentColor", fillOpacity: 0.08 }} content={<Tip fmt={(v) => `${money(v)} ${cur}`} />} />
                  <Bar dataKey="value" name={t("total")} radius={[0, 6, 6, 0]} maxBarSize={26} isAnimationActive={false} label={{ position: "right", fontSize: 11, fill: "currentColor", formatter: (v) => compact.format(v) }}>
                    {top.map((_, i) => <Cell key={i} fill={i === 0 ? COLORS.amber : COLORS.sky} />)}
                  </Bar>
                </RBarChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </div>

        <div className={card}>
          <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">{t("dash_aging")} <span className="font-normal text-slate-400">({cur})</span></h3><button onClick={() => onGo("payments")} className="flex items-center gap-0.5 text-xs font-medium text-sky-600 hover:underline">{t("dash_openPayments")}<ChevronRight size={14} className="rtl:rotate-180" /></button></div>
          <ChartBox height={170}>
            <ResponsiveContainer width="100%" height="100%">
              <RBarChart data={agingData} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} width={44} tickFormatter={(v) => compact.format(v)} />
                <Tooltip cursor={{ fill: "currentColor", fillOpacity: 0.08 }} content={<Tip fmt={(v) => `${money(v)} ${cur}`} labelFmt={(l) => `${l} ${t("pay_days")}`} />} />
                <Bar dataKey="value" name={t("pay_remaining")} radius={[5, 5, 0, 0]} maxBarSize={56} isAnimationActive={false} label={{ position: "top", fontSize: 10, fill: "currentColor", formatter: (v) => (v > 0 ? compact.format(v) : "") }}>
                  {agingData.map((d) => <Cell key={d.key} fill={AGING_COLOR[d.key]} />)}
                </Bar>
              </RBarChart>
            </ResponsiveContainer>
          </ChartBox>
          {rec.rows.length > 0 && (
            <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
              {rec.rows.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: AGING_COLOR[r.bucket] }}>{r.age}{t("pay_dayShort")}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{r.account.name}</span>
                  <span className="font-mono text-xs text-slate-400">{r.delivery.orderNo}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-900">{money(r.remaining)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ---------- production, last 14 days ---------- */}
      <div className={card}>
        <h3 className="mb-3 text-sm font-semibold text-slate-800">{t("dash_prod14")} <span className="font-normal text-slate-400">({t("p_outMeters")})</span></h3>
        {!prod ? <p className="py-16 text-center text-sm text-slate-300">…</p> : (
          <ChartBox height={250}>
            <ResponsiveContainer width="100%" height="100%">
              <RBarChart data={prod.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="day" {...axisProps} interval={1} />
                <YAxis {...axisProps} width={44} tickFormatter={(v) => compact.format(v)} />
                <Tooltip cursor={{ fill: "currentColor", fillOpacity: 0.08 }} content={<Tip fmt={(v) => fmtN(v)} />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {STAGE_KEYS.map((k) => <Bar key={k} dataKey={k} name={t(`p_${k}`)} fill={STAGE_COLOR[k]} radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false} />)}
              </RBarChart>
            </ResponsiveContainer>
          </ChartBox>
        )}
      </div>
    </div>
  );
}
