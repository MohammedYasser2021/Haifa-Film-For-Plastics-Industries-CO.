import React, { useEffect, useMemo, useState } from "react";
import { Plus, X, Search, AlertTriangle, Link2 } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { fetchEntries } from "../lib/productionApi";
import { lotsFromEntries, lotMatches, linkFromLot, manualLink, resolveLink, normLot, indexTrace } from "../lib/trace";
import { fmtN } from "../lib/production";

const base = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
const STAGE_CHIP = { blow: "bg-sky-50 text-sky-700 ring-sky-200", print: "bg-amber-50 text-amber-700 ring-amber-200", coat: "bg-emerald-50 text-emerald-700 ring-emerald-200" };

export const LotChip = ({ stage, children }) => <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-semibold ring-1 ${STAGE_CHIP[stage] || "bg-slate-100 text-slate-700 ring-slate-200"}`}>{children}</span>;
export const lotLine = (l) => [l.plan && `#${l.plan}`, l.customer, l.type, (l.specs || []).slice(0, 2).join(", ") + ((l.specs || []).length > 2 ? "…" : ""), l.meters ? `${fmtN(l.meters)} m` : ""].filter(Boolean).join(" · ");

// "Production batches" block of the delivery form: the batches this delivery was made from.
//   links = [{ lot, stage, snapshot, note, manual }]    onChange(links)
export default function LotPicker({ links, onChange, buyer = "" }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState(null);     // loaded the first time the picker is opened
  const [loadErr, setLoadErr] = useState(false);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const [mine, setMine] = useState(true);           // only batches written for this buyer (+ batches with no customer)

  useEffect(() => {
    if (!open || entries) return;
    fetchEntries().then(setEntries).catch(() => { setEntries([]); setLoadErr(true); });
  }, [open, entries]);

  const lots = useMemo(() => lotsFromEntries(entries || []), [entries]);
  const { lotMap } = useMemo(() => indexTrace(lots, []), [lots]);
  const have = new Set(links.map((l) => normLot(l.lot)));
  const b = buyer.trim().toLowerCase();
  const shown = useMemo(() => lots.filter((l) => !have.has(normLot(l.code)) && (stage === "all" || l.stage === stage) && lotMatches(l, q)
    && (!mine || !b || !l.customer || l.customer.toLowerCase().includes(b) || b.includes(l.customer.toLowerCase()))).slice(0, 40), [lots, links, stage, q, mine, b]);

  const add = (l) => onChange([...links, l]);
  const typed = normLot(q);
  const canTyped = open && typed.length >= 3 && !have.has(typed) && !lotMap.has(typed) && /[A-Z0-9]/.test(typed);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Link2 size={15} />{t("tr_title")}</h3>
        <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 transition hover:bg-sky-100"><Plus size={16} />{t("tr_add")}</button>
      </div>
      <p className="mt-1 text-xs text-slate-400">{t("tr_hint")}</p>

      {links.length > 0 && (
        <ul className="mt-3 space-y-2">
          {links.map((lk, i) => {
            const { lot, changed } = entries ? resolveLink(lk, lotMap) : { lot: null, changed: false };
            const s = lk.snapshot && Object.keys(lk.snapshot).length ? lk.snapshot : null;
            const info = lot || s;
            return (
              <li key={lk.lot} className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <LotChip stage={lk.stage}>{lk.lot}</LotChip>
                  {info && <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{info.date} · {lotLine(info)}</span>}
                  {!info && <span className="flex-1 text-xs text-slate-400">{t("tr_manual")}</span>}
                  <button type="button" onClick={() => onChange(links.filter((_, j) => j !== i))} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><X size={15} /></button>
                </div>
                {changed && <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-700"><AlertTriangle size={13} className="mt-px shrink-0" />{t("tr_changed")}</p>}
                <input className={`${base} mt-2 !py-1.5 text-xs`} value={lk.note || ""} placeholder={t("tr_notePlaceholder")} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} />
              </li>
            );
          })}
        </ul>
      )}

      {open && (
        <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/40 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[12rem] flex-1"><Search size={15} className="pointer-events-none absolute start-3 top-2.5 text-slate-400" />
              <input autoFocus className={`${base} ps-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("tr_search")} />
            </div>
            <select className={`${base} !w-auto`} value={stage} onChange={(e) => setStage(e.target.value)}>
              <option value="all">{t("tr_allStages")}</option>{["blow", "print", "coat"].map((k) => <option key={k} value={k}>{t(`p_${k}`)}</option>)}
            </select>
          </div>
          {buyer.trim() && <label className="mt-2 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="h-4 w-4 accent-sky-600" checked={mine} onChange={(e) => setMine(e.target.checked)} />{t("tr_onlyBuyer")}: <b>{buyer}</b></label>}
          {entries === null ? <p className="py-6 text-center text-sm text-slate-400">…</p> : loadErr ? <p className="py-4 text-center text-sm text-amber-700">{t("tr_loadError")}</p> : (
            <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
              {canTyped && <li><button type="button" onClick={() => { add(manualLink(q)); setQ(""); }} className="flex w-full items-center gap-2 rounded-lg border border-dashed border-sky-300 bg-white px-3 py-2 text-start text-sm text-sky-700 hover:bg-sky-50"><Plus size={14} />{t("tr_useTyped")} <b className="font-mono">{typed}</b></button></li>}
              {shown.map((l) => (
                <li key={l.code}><button type="button" onClick={() => add(linkFromLot(l))} className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-white px-3 py-2 text-start text-sm hover:bg-sky-50">
                  <LotChip stage={l.stage}>{l.code}</LotChip><span className="text-xs text-slate-400">{l.date}</span><span className="min-w-0 flex-1 basis-full truncate text-xs text-slate-600 sm:basis-auto">{lotLine(l)}</span>
                </button></li>
              ))}
              {!shown.length && !canTyped && <li className="py-4 text-center text-sm text-slate-400">{t("tr_none")}</li>}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
