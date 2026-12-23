import React from "react";
import { CheckCircle2, Pencil, Save } from "lucide-react";
import CheckScreen, { PageBar, n2 } from "./CheckKit";
import IssueShort from "./IssueShort";
import { Spinner } from "./Spinner";
import { useI18n } from "../lib/i18n";
import { totals, itemSqm, isAdhesive, num } from "../lib/utils";

// "3, 4, 5, 6, 9" -> "3–6, 9"
const ranges = (text) => text.replace(/\d+(?:, \d+)+/g, (run) => run.split(", ").map(Number).reduce((a, p) => { const l = a[a.length - 1]; if (l && p === l[1] + 1) l[1] = p; else a.push([p, p]); return a; }, []).map(([x, y]) => (x === y ? x : `${x}–${y}`)).join(", "));

// one big number, compared with what is written on the paper
function Total({ label, value, paper, tolerance, t }) {
  const has = paper != null;
  const ok = has && Math.abs(paper - value) <= tolerance;
  const tone = !has ? "border-slate-200 bg-white" : ok ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50";
  return (
    <div className={`rounded-2xl border-2 p-3 ${tone}`}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="text-3xl font-extrabold tabular-nums text-slate-900">{n2(value)}</p>
      <p className={`mt-1 text-xs font-semibold ${!has ? "text-slate-400" : ok ? "text-emerald-700" : "text-red-700"}`}>
        {!has ? t("rvNoPaper") : ok ? `✓ ${t("paperTotal")} ${n2(paper)}` : `✗ ${t("paperTotal")} ${n2(paper)} (${value > paper ? "+" : ""}${n2(value - paper)})`}
      </p>
    </div>
  );
}

// Full-screen check of the import against the scanned notes: one delivery at a time, the paper beside it.
export default function ReviewMode({ rows, activeId, onActive, checked, onMatch, onEdit, onClose, scan, link, onLink, scans, gaps, saveCount, onSave, saving, paused, state }) {
  const { t } = useI18n();
  const at = Math.max(0, rows.findIndex((r) => r.id === activeId));
  const row = rows[at];
  const d = row.delivery, adh = isAdhesive(d), sum = totals(d);
  const isChecked = checked(row), saved = state[row.id] === "saved";
  const items = rows.map((r) => ({ id: r.id, done: checked(r), title: r.delivery.buyer || "—", sub: `${r.delivery.date} · ${n2(totals(r.delivery).qty)} ${t("roll")}`, find: `${r.delivery.orderNo} ${r.delivery.buyer} ${totals(r.delivery).qty}`,
    tag: !checked(r) && r.status !== "ok" && <span className={`text-[11px] font-semibold ${r.status === "error" ? "text-red-600" : "text-amber-700"}`}>{t(`status_${r.status}`)}</span> }));
  return (
    <CheckScreen title={t("rvTitle")} items={items} activeId={row.id} onSelect={onActive} onClose={onClose} paused={paused} onEnter={scan ? () => onMatch(row) : null} scan={scan}
      headerExtra={<button type="button" onClick={onSave} disabled={saving || !saveCount} className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{saving ? <Spinner size={15} /> : <Save size={15} />}{t("rvSaveChecked")} ({saveCount})</button>}
      pageBar={<PageBar file={link.file} page={link.page} scans={scans} onLink={onLink} note={gaps.length ? `${t("rvGaps")}: ${gaps.map(ranges).join(" · ")}` : ""} />}
      buttons={<>
        {!saved && <button type="button" onClick={() => onEdit(row)} className="flex items-center gap-2 rounded-xl border-2 border-amber-300 px-5 py-3 font-bold text-amber-700"><Pencil size={16} />{t("edit")}</button>}
        <button type="button" onClick={() => onMatch(row)} disabled={!scan} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-lg font-bold text-white disabled:opacity-40 ${isChecked ? "bg-emerald-700" : "bg-emerald-600 hover:bg-emerald-700"}`}><CheckCircle2 size={20} />{t(saved ? "status_saved" : isChecked ? "scanChecked" : "scanMatches")}</button>
      </>}>
      <div>
        <p className="text-2xl font-bold">{d.buyer || "—"}</p>
        <p className="text-sm text-slate-500">{d.date} · <span className="font-mono">{d.orderNo || "—"}</span></p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Total t={t} label={t("rvRolls")} value={sum.qty} paper={row.paperRolls} tolerance={0} />
        <Total t={t} label={adh ? t("netWeight") : t("rvSqm")} value={adh ? sum.nw : sum.sqm} paper={adh ? row.paperKg : row.paperSqm} tolerance={0.3} />
      </div>
      {(row.status === "dup" || row.hold) && <p className="rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-700">{t("rvMaybeSaved")}</p>}
      <IssueShort row={row} />
      <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {d.items.map((i) => (
          <li key={i.id} className="border-b border-slate-100 px-4 py-2 last:border-0">
            <div className="flex items-baseline gap-3 font-mono"><b className="text-base">{i.width} × {i.length}</b><b className="ms-auto text-lg">× {i.qty}</b><span className="w-24 text-end text-sm text-slate-500">{adh ? `${i.nw || "—"} kg` : n2(itemSqm(i))}</span></div>
            <p className="text-xs text-slate-500">{[i.color, num(i.thickness) ? `${i.thickness} mic` : "", i.viscosity, i.logo].filter(Boolean).join(" · ")}</p>
          </li>
        ))}
      </ul>
      {row.pageEnd > Number(link.page) && <p className="text-xs font-semibold text-violet-700">{t("rvContinues")} {row.pageEnd}</p>}
    </CheckScreen>
  );
}
