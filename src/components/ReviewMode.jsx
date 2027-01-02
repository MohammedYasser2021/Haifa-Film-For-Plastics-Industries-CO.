import React from "react";
import { CheckCircle2, Pencil, Save } from "lucide-react";
import CheckScreen, { PageBar, n2 } from "./CheckKit";
import { Spinner } from "./Spinner";
import { useI18n } from "../lib/i18n";
import { totals, itemSqm, isAdhesive, num } from "../lib/utils";

const fill = (s, args) => args.reduce((x, a, i) => x.replaceAll(`{${i}}`, String(a)), s);

// "3, 4, 5, 6, 9" -> "3–6, 9"
const ranges = (text) => text.replace(/\d+(?:, \d+)+/g, (run) => run.split(", ").map(Number).reduce((a, p) => { const l = a[a.length - 1]; if (l && p === l[1] + 1) l[1] = p; else a.push([p, p]); return a; }, []).map(([x, y]) => (x === y ? x : `${x}–${y}`)).join(", "));

const TEXT = {
  ar: { correct: "صح", done: "تمت المراجعة", count: "تسليم في الإكسل", sheet: "إجمالي الورقة مختلف:", saved: "موجود في السيستم.", maybe: "ممكن يكون موجود في السيستم.", anyway: "احفظه برضه كتسليم جديد" },
  en: { correct: "Correct", done: "Reviewed", count: "deliveries in the Excel", sheet: "The paper total is different:", saved: "Already in the system.", maybe: "May already be in the system.", anyway: "Save it anyway as a new delivery" },
  zh: { correct: "正确", done: "已核对", count: "张发货单（Excel）", sheet: "与单据合计不一致：", saved: "系统中已有。", maybe: "系统中可能已有。", anyway: "仍作为新发货单保存" },
};

// Full-screen check of the import against the scanned notes, kept as simple as the customer review: list | delivery | PDF.
export default function ReviewMode({ rows, activeId, onActive, checked, onMatch, onEdit, onClose, scan, link, onLink, scans, gaps, saveCount, onSave, saving, paused, state, onCompare, chosen, onChoose }) {
  const { t, lang } = useI18n(), T = TEXT[lang] || TEXT.en;
  const at = Math.max(0, rows.findIndex((r) => r.id === activeId));
  const row = rows[at];
  const d = row.delivery, adh = isAdhesive(d), sum = totals(d);
  const isChecked = checked(row), saved = state[row.id] === "saved", dup = row.status === "dup";
  const size = adh ? sum.nw : sum.sqm, unit = adh ? "kg" : "m²", paper = adh ? row.paperKg : row.paperSqm;
  // shown only when the paper says something else
  const wrong = [
    row.paperRolls != null && row.paperRolls !== sum.qty && `${n2(row.paperRolls)} ${t("roll")}`,
    paper != null && Math.abs(paper - size) > 0.3 && `${n2(paper)} ${unit}`,
  ].filter(Boolean);
  const errors = row.issues.filter((i, k) => i.level === "error" && row.issues.findIndex((x) => x.code === i.code) === k);
  const items = rows.map((r, k) => ({ id: r.id, done: checked(r), title: `${k + 1}. ${r.delivery.buyer || "—"}`, sub: `${r.delivery.date} · ${n2(totals(r.delivery).qty)} ${t("roll")}`, find: `${r.delivery.orderNo} ${r.delivery.buyer} ${totals(r.delivery).qty}`,
    tag: (r.status === "dup" || r.status === "error") && <span className={`text-[11px] font-semibold ${r.status === "error" ? "text-red-600" : "text-slate-500"}`}>{t(`status_${r.status}`)}</span> }));
  const note = `${rows.length} ${T.count}${gaps.length ? ` · ${t("rvGaps")}: ${gaps.map(ranges).join(" · ")}` : ""}`;
  return (
    <CheckScreen title={t("rvTitle")} items={items} activeId={row.id} onSelect={onActive} onClose={onClose} paused={paused} onEnter={scan ? () => onMatch(row) : null} scan={scan}
      headerExtra={<button type="button" onClick={onSave} disabled={saving || !saveCount} className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{saving ? <Spinner size={15} /> : <Save size={15} />}{t("rvSaveChecked")} ({saveCount})</button>}
      pageBar={<PageBar file={link.file} page={link.page} scans={scans} onLink={onLink} note={note} />}
      buttons={<>
        {!saved && <button type="button" onClick={() => onEdit(row)} className="flex items-center gap-2 rounded-xl border-2 border-amber-300 px-4 py-3 font-bold text-amber-700"><Pencil size={16} />{t("edit")}</button>}
        <button type="button" onClick={() => onMatch(row)} disabled={!scan} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-lg font-bold text-white disabled:opacity-40"><CheckCircle2 size={20} />{saved ? t("status_saved") : isChecked ? T.done : T.correct}</button>
      </>}>
      <div>
        <p className="text-2xl font-bold">{d.date}</p>
        <p className="text-sm text-slate-500">{d.buyer || "—"} · <span className="font-mono">{d.orderNo || "—"}</span></p>
      </div>
      <p className="text-xl font-extrabold tabular-nums">{n2(sum.qty)} {t("roll")} · {n2(size)} {unit}</p>
      {wrong.length > 0 && <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{T.sheet} {wrong.join(" · ")}</p>}
      {errors.map((i) => <p key={i.code} className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{fill(t(`iss_${i.code}`), i.args)}</p>)}
      {!saved && (dup || row.hold) && (
        <div className="space-y-2 rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-700">
          <p className="flex items-center gap-2">{dup ? T.saved : T.maybe}{row.saved?.length > 0 && <button type="button" onClick={() => onCompare(row)} className="ms-auto rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white">{t("cmpButton")}</button>}</p>
          {!dup && row.status !== "error" && <label className="flex items-center gap-2"><input type="checkbox" checked={chosen.has(row.id)} onChange={() => onChoose(row.id)} />{T.anyway}</label>}
        </div>
      )}
      {state[row.id] === "failed" && <p className="text-sm font-semibold text-red-600">{t("saveError")}</p>}
      <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm">
        {d.items.map((i) => (
          <li key={i.id} className="border-b border-slate-100 px-3 py-2 last:border-0">
            <span className="font-mono font-semibold">{i.width} × {i.length}</span><b className="ms-2 font-mono">× {i.qty}</b>
            <span className="ms-2 text-xs text-slate-500">{adh ? `${i.nw || "—"} kg` : `${n2(itemSqm(i))} m²`}</span>
            <span className="block text-xs text-slate-500">{[i.color, num(i.thickness) ? `${i.thickness} mic` : "", i.viscosity, i.logo].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
      {row.pageEnd > Number(link.page) && <p className="text-xs font-semibold text-violet-700">{t("rvContinues")} {row.pageEnd}</p>}
    </CheckScreen>
  );
}
