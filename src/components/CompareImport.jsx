import React, { useState } from "react";
import Modal from "./Modal";
import MergeOld from "./MergeOld";
import { compareItems, FIELDS, value } from "../lib/compare";
import { useI18n } from "../lib/i18n";
import { totals, isAdhesive } from "../lib/utils";

const HEAD = { size: "cmpSize", qty: "qty", gw: "cmpGw", nw: "cmpNw", color: "cmpColor", logo: "cmpLogo", viscosity: "cmpVisc", thickness: "cmpThick", price: "cmpPrice" };

// two "sheets of paper": the saved delivery and the one in the file, the same line at the same height
export default function CompareImport({ row, customers, onClose, onReplace, onMerge }) {
  const { t } = useI18n();
  const [which, setWhich] = useState(() => {   // start with the saved delivery that is the most alike
    if (row.split) return 0;
    const score = (e) => compareItems(row.delivery.items, e.items, isAdhesive(e)).filter((p) => p.kind === "same").length;
    return row.saved.reduce((best, e, i) => (score(e) > score(row.saved[best]) ? i : best), 0);
  });
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [merging, setMerging] = useState(false);
  const file = row.split ? row.split[which] : row.delivery, saved = row.saved[which], adh = isAdhesive(file), fields = FIELDS(adh);
  const pairs = compareItems(file.items, saved.items, adh);
  const count = (k) => pairs.filter((p) => p.kind === k).length;
  const head = ["date", "buyer", "orderNo"].map((k) => ({ k, differs: String(file[k] || "") !== String(saved[k] || "") }));
  const losesPrice = saved.items.some((i) => parseFloat(i.price) > 0) && !file.items.some((i) => parseFloat(i.price) > 0);
  const allSame = count("same") === pairs.length && head.every((h) => !h.differs);

  const sheet = (side, d, title) => {
    const sum = totals(d);
    return (
      <div className="rounded-lg border border-[#d6d3d1] bg-[#fffdf7] text-[#0f172a] shadow-md">
        <div className="border-b-2 border-[#d6d3d1] px-4 py-3">
          <div className="flex items-baseline justify-between"><b className="text-base">{title}</b><span className="font-mono text-sm font-bold text-[#b91c1c]">{String(d.notes || "").replace(/^Invoice\s*/i, "")}</span></div>
          {head.map((h) => <p key={h.k} className={`truncate text-sm ${h.differs ? "rounded bg-[#fcd34d] px-1 font-semibold" : ""}`}><span className="text-[#57534e]">{t(h.k)}: </span>{d[h.k] || "—"}</p>)}
        </div>
        <table className="w-full table-fixed border-collapse text-[13px] text-[#0f172a]">
          <thead><tr><th className="w-8 border border-[#d6d3d1] py-1">#</th>{fields.map((f) => <th key={f} className="border border-[#d6d3d1] py-1 font-semibold">{t(HEAD[f])}</th>)}</tr></thead>
          <tbody>
            {pairs.map((p, k) => {
              if (onlyDiff && p.kind === "same") return null;
              const it = p[side];
              return (
                <tr key={k} className={`h-8 ${!it ? "bg-[repeating-linear-gradient(45deg,#fecaca,#fecaca_6px,#fffdf7_6px,#fffdf7_12px)]" : p.kind.startsWith("only") ? "bg-[#fecaca]" : ""}`}>
                  <td className={`border border-[#d6d3d1] text-center ${p.kind === "same" ? "font-bold text-[#047857]" : "font-bold text-[#b91c1c]"}`}>{p.kind === "same" ? "✓" : k + 1}</td>
                  {fields.map((f) => <td key={f} title={it ? value(it, f) : ""} className={`truncate border border-[#d6d3d1] px-1 text-center font-mono ${it && p.diff.includes(f) ? "bg-[#fcd34d] font-bold" : ""}`}>{it ? value(it, f).replace(/^Logo:/, "") || "—" : ""}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="border-t-2 border-[#d6d3d1] px-4 py-2 text-sm font-semibold">{t("qty")}: {sum.qty} · {adh ? `${Math.round(sum.nw * 100) / 100} kg` : `${Math.round(sum.sqm * 100) / 100} m²`}</p>
      </div>
    );
  };

  if (merging) return <MergeOld saved={saved} file={file} customers={customers} onSave={(d) => onMerge(d, which)} onClose={() => setMerging(false)} />;

  return (
    <Modal size="max-w-7xl" title={t("cmpTitle")} subtitle={`${file.date} · ${file.orderNo || "—"}`} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-2 text-xs font-medium">
        {row.saved.length > 1 && row.saved.map((e, i) => <button key={e.id} onClick={() => setWhich(i)} className={`rounded-lg border px-2.5 py-1 ${i === which ? "border-sky-600 bg-sky-50 text-sky-700" : "border-slate-200"}`}>{t("cmpSaved")} {i + 1} ({totals(e).qty})</button>)}
        {allSame ? <span className="rounded-full bg-[#a7f3d0] px-3 py-1 text-[#064e3b]">✓ {t("cmpAllSame")}</span> : <>
          <span className="rounded-full bg-[#a7f3d0] px-2 py-1 text-[#064e3b]">{t("cmpSame")}: {count("same")}</span>
          <span className="rounded-full bg-[#fcd34d] px-2 py-1 text-[#451a03]">{t("cmpDiff")}: {count("diff")}</span>
          <span className="rounded-full bg-[#fecaca] px-2 py-1 text-[#7f1d1d]">{t("cmpOnlyFile")}: {count("onlyFile")}</span>
          <span className="rounded-full bg-[#fecaca] px-2 py-1 text-[#7f1d1d]">{t("cmpOnlySaved")}: {count("onlySaved")}</span></>}
        <label className="ms-auto flex items-center gap-1.5"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />{t("cmpOnlyDiff")}</label>
      </div>
      {row.level === 1 && <p className="bg-[#fecaca] px-5 py-2 text-sm font-semibold text-[#7f1d1d]">{t("iss_matchUnsure")}</p>}
      <div className="min-h-0 flex-1 overflow-auto bg-[#d6d3d1] p-4">
        <div className="grid min-w-[900px] grid-cols-2 gap-4">{sheet("saved", saved, t("cmpSaved"))}{sheet("file", file, t("cmpFile"))}</div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3">
        {onReplace && losesPrice && <span className="text-sm font-medium text-red-600">{t("cmpLosesPrice")}</span>}
        <button onClick={() => setMerging(true)} className="ms-auto rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700">{t("mrgOpen")}</button>
        {onReplace && <button onClick={onReplace} className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600">{t("importReplace")}</button>}
      </div>
    </Modal>
  );
}
