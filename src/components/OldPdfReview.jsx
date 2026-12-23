import React from "react";
import { CheckCircle2, Pencil, Plus } from "lucide-react";
import CheckScreen, { PageBar, n2 } from "./CheckKit";
import { splitScan } from "../lib/scan";
import { useI18n } from "../lib/i18n";
import { compareItems } from "../lib/compare";
import { totals, itemSqm, isAdhesive, num } from "../lib/utils";

const spec = (i) => [i.color, num(i.thickness) ? `${i.thickness} mic` : "", i.viscosity, i.logo].filter(Boolean).join(" · ");

// Review old, full screen: the paper beside the delivery as it is in the file AND as it is saved in the system.
export default function OldPdfReview({ units, at, T, isDone, onSelect, onClose, paused, scan, link, onLink, scans, actions }) {
  const { t } = useI18n();
  const u = units[at], file = u.file, saved = u.saved, d = file || saved, adh = isAdhesive(d);
  const pairs = file && saved ? compareItems(file.items, saved.items, adh) : (d.items.map((i) => ({ kind: "same", file: file ? i : null, saved: file ? null : i, diff: [] })));
  const paper = u.row && !u.row.split ? { qty: u.row.paperRolls, sqm: adh ? u.row.paperKg : u.row.paperSqm } : {};
  const done = isDone(u);
  const items = units.map((x) => { const e = x.file || x.saved; return { id: x.key, done: isDone(x), title: e.buyer || "—", sub: `${e.date} · ${n2(totals(e).qty)} ${t("roll")}`, find: `${e.orderNo} ${e.buyer} ${totals(e).qty}`,
    tag: x.type !== "same" && <span className={`text-[11px] font-semibold ${x.type === "new" ? "text-red-600" : "text-amber-700"}`}>{T[x.type]}</span> }; });
  const card = (label, x) => {
    if (!x) return null;
    const s = totals(x);
    return (
      <div className="rounded-2xl border-2 border-slate-200 bg-white p-3">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <p className="text-xl font-extrabold tabular-nums">{n2(s.qty)} <span className="text-xs font-medium text-slate-500">{t("roll")}</span></p>
        <p className="text-xl font-extrabold tabular-nums">{n2(adh ? s.nw : s.sqm)} <span className="text-xs font-medium text-slate-500">{adh ? "kg" : "m²"}</span></p>
      </div>
    );
  };
  const line = (i, diff) => i && (
    <>
      <span className={`font-mono font-semibold ${diff.includes("size") ? "rounded bg-[#fcd34d] px-1 text-[#451a03]" : ""}`}>{i.width} × {i.length}</span>
      <span className={`ms-2 font-mono font-bold ${diff.includes("qty") ? "rounded bg-[#fcd34d] px-1 text-[#451a03]" : ""}`}>× {i.qty}</span>
      <span className="ms-2 text-xs text-slate-500">{adh ? `${i.nw || "—"} kg` : `${n2(itemSqm(i))} m²`}</span>
      <span className={`block text-xs ${diff.some((f) => ["color", "logo", "thickness", "viscosity"].includes(f)) ? "font-semibold text-amber-700" : "text-slate-500"}`}>{spec(i)}</span>
    </>
  );

  return (
    <CheckScreen title={t("rvTitle")} items={items} activeId={u.key} onSelect={onSelect} onClose={onClose} paused={paused} onEnter={actions.correct} scan={scan}
      pageBar={<PageBar file={link.file} page={link.file ? link.page : splitScan(scan).page} scans={scans} onLink={onLink} />}
      buttons={<>
        {actions.open && <button type="button" onClick={actions.open} className="flex items-center gap-2 rounded-xl border-2 border-amber-300 px-4 py-3 font-bold text-amber-700"><Pencil size={16} />{T.open}</button>}
        {actions.add && <button type="button" onClick={actions.add} className="flex items-center gap-2 rounded-xl border-2 border-sky-600 px-4 py-3 font-bold text-sky-700"><Plus size={16} />{T.add}</button>}
        {actions.correct && <button type="button" onClick={actions.correct} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-lg font-bold text-white ${done ? "bg-emerald-700" : "bg-emerald-600 hover:bg-emerald-700"}`}><CheckCircle2 size={20} />{done ? T.done : T.correct}</button>}
        {actions.undo && <button type="button" onClick={actions.undo} className="rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-600">{T.undo}</button>}
      </>}>
      <div>
        <p className="text-2xl font-bold">{d.buyer || "—"}</p>
        <p className="text-sm text-slate-500">{d.date} · <span className="font-mono">{d.orderNo || "—"}</span></p>
      </div>
      {u.type === "new" && saved && <p className="rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-700">{T.unsure}</p>}
      {u.type === "new" && u.row.status === "error" && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{T.bad}</p>}
      <div className="grid grid-cols-2 gap-3">{card(t("cmpFile"), file)}{card(t("cmpSaved"), saved)}</div>
      {(paper.qty != null || paper.sqm != null) && <p className="text-sm text-slate-500">{t("paperTotal")}: <b className="text-slate-900">{paper.qty != null && `${n2(paper.qty)} ${t("roll")}`} {paper.sqm != null && `· ${n2(paper.sqm)} ${adh ? "kg" : "m²"}`}</b></p>}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm">
        {pairs.map((p, k) => (
          <div key={k} className={`grid gap-2 border-b border-slate-100 px-3 py-2 last:border-0 ${file && saved ? "grid-cols-2" : ""} ${p.kind.startsWith("only") ? "bg-red-50" : ""}`}>
            {file && <div>{line(p.file, p.diff || []) || "—"}</div>}
            {saved && <div>{line(p.saved, p.diff || []) || "—"}</div>}
          </div>
        ))}
      </div>
      {u.row?.pageEnd > Number(link.page) && <p className="text-xs font-semibold text-violet-700">{t("rvContinues")} {u.row.pageEnd}</p>}
      {actions.correct && saved && <p className="text-xs text-slate-400">{T.hint}</p>}
    </CheckScreen>
  );
}
