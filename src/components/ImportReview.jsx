import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReviewMode from "./ReviewMode";
import IssueShort from "./IssueShort";
import { splitScan, joinScan } from "../lib/scan";
import DragScroll from "./DragScroll";
import { CheckCircle2, Pencil, FileCheck2 } from "lucide-react";
import { Stats, bigButton } from "./CheckKit";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { totals, isAdhesive } from "../lib/utils";
import { Spinner } from "./Spinner";
import Modal from "./Modal";
import DeliveryForm from "./DeliveryForm";
import CompareImport from "./CompareImport";
import MissingSender from "./MissingSender";
import { saveDelivery } from "../lib/api";

// Review table of the import: shows what was found, lets the person fix a delivery with the normal form, and saves the chosen ones.
const CHECK_KEY = "importChecked";
const BADGE = { ok: "bg-emerald-50 text-emerald-700", review: "bg-amber-50 text-amber-700", error: "bg-red-50 text-red-700", dup: "bg-slate-100 text-slate-600", saved: "bg-sky-50 text-sky-700" };
const fill = (s, args) => args.reduce((x, a, i) => x.replaceAll(`{${i}}`, String(a)), s);

export default function ImportReview({ built, customers, onSaved, scans = [], uploading = false, step }) {
  const { t, lang } = useI18n();
  const { success, error, confirm } = useFeedback();
  const [rows, setRows] = useState(built.rows);
  const [chosen, setChosen] = useState(() => new Set(built.rows.filter((r) => !r.hold && (r.status === "ok" || r.status === "review")).map((r) => r.id)));
  const [state, setState] = useState({});              // row id -> saving | saved | failed
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [comparing, setComparing] = useState(null);

  // ---- checking against the scanned PDF ----
  const [active, setActive] = useState(null);             // delivery shown in the review screen
  const [reviewing, setReviewing] = useState(false);
  const [links, setLinks] = useState({});                 // row id -> { file, page } chosen by hand
  const [lastPage, setLastPage] = useState({});           // pdf path -> last page looked at (only for showing, never saved)
  const [table, setTable] = useState(false);              // the detailed table is hidden while there is a PDF
  const opened = useRef(false);
  const [marks, setMarks] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(CHECK_KEY) || "[]")); } catch { return new Set(); } });
  const signature = (r) => JSON.stringify([r.pages[0], r.delivery.date, r.delivery.buyer, r.delivery.orderNo, r.delivery.items.map((x) => [x.width, x.length, x.qty, x.color, x.logo, x.thickness, x.viscosity, x.nw])]);
  const isChecked = (r) => marks.has(signature(r));
  const keep = (next) => {
    setMarks(next);
    try { localStorage.setItem(CHECK_KEY, JSON.stringify([...next].slice(-2000))); } catch { /* storage blocked: the marks just are not kept */ }
  };
  const unmark = (r) => { const n = new Set(marks); n.delete(signature(r)); keep(n); };
  const baseName = (s) => String(s || "").replace(/\.[^.]+$/, "").trim().toLowerCase();
  const linkOf = (r) => {
    const own = links[r.id];
    const same = scans.find((s) => r.pages[0].toLowerCase().startsWith(`${baseName(s.name)}·`));   // PDF named like the Excel file
    const file = scans.find((s) => s.path === own?.file) || same || (scans.length === 1 ? scans[0] : null);
    return { file: file?.path || "", page: own ? own.page : r.page || "" };
  };
  const setLink = (r, patch) => {
    const next = { ...linkOf(r), ...patch };
    setLinks((p) => ({ ...p, [r.id]: next }));
    if (next.page) setLastPage((p) => ({ ...p, [next.file]: next.page }));
    unmark(r);
  };
  const scanOf = (r) => { const l = linkOf(r); return joinScan(l.file, l.page); };
  const withScan = (r, d) => ({ ...d, scanPath: d.scanPath || scanOf(r) });
  // what the screen shows: the Excel page, else the page chosen by hand, else stay where the person is in the PDF
  const viewOf = (r) => { const l = linkOf(r); return { file: l.file, page: links[r.id] ? l.page : l.page || lastPage[l.file] || 1 }; };
  // every delivery of the Excel, already saved ones too, in the order of the PDF
  const toCheck = [...rows].sort((a, b) => (a.page || Infinity) - (b.page || Infinity) || a.pages[0].localeCompare(b.pages[0], undefined, { numeric: true }));
  const activeRow = toCheck.find((r) => r.id === active) || toCheck[0];
  const checkedN = toCheck.filter(isChecked).length;
  const markChecked = (r) => {
    const next = new Set(marks).add(signature(r));
    keep(next);
    const at = toCheck.findIndex((x) => x.id === r.id);
    const after = [...toCheck.slice(at + 1), ...toCheck.slice(0, at)].find((x) => !next.has(signature(x)));
    if (after) setActive(after.id);
  };
  const openReview = (id) => { setActive(id || (toCheck.find((r) => !isChecked(r)) || toCheck[0])?.id); setReviewing(true); };
  // as soon as both the Excel and the PDF are there, go straight to the review screen
  useEffect(() => {
    if (opened.current || !scans.length || !rows.length) return;
    opened.current = true;
    openReview();
  }, [scans.length]);
  // pages of the PDF that no delivery uses: a note that was skipped by the conversion shows up here
  const gaps = scans.flatMap((s) => {
    const mine = rows.filter((r) => linkOf(r).file === s.path);
    if (!mine.length || mine.some((r) => !linkOf(r).page)) return [];
    const used = new Set();
    mine.forEach((r) => { const from = Number(linkOf(r).page), to = Math.max(from, links[r.id] ? from : r.pageEnd || from); for (let p = from; p <= Math.min(to, from + 500); p++) used.add(p); });
    const last = s.pages || Math.max(...used);
    const free = Array.from({ length: last }, (_, k) => k + 1).filter((p) => !used.has(p));
    return free.length ? [`${scans.length > 1 ? `${s.name}: ` : ""}${free.join(", ")}`] : [];
  });

  const selectable = (r) => r.status !== "error" && r.status !== "dup" && state[r.id] !== "saved";
  const status = (r) => (state[r.id] === "saved" ? "saved" : r.status);
  const toggle = (id) => setChosen((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const pick = rows.filter((r) => selectable(r) && !r.hold);   // a possible match is ticked one by one, never by "select all"
  const allOn = pick.length > 0 && pick.every((r) => chosen.has(r.id));

  const saveRow = async (row, delivery, replace = null) => {
    setState((p) => ({ ...p, [row.id]: "saving" }));
    // replace = the saved delivery (same order no. + date) that this one overwrites: same id, so it is an update, not a second copy
    delivery = withScan(row, delivery);
    const d = replace ? { ...delivery, id: replace.id, updatedAt: replace.updatedAt, createdAt: replace.createdAt, receiver: delivery.receiver || replace.receiver, scanPath: delivery.scanPath || replace.scanPath, notes: delivery.notes || replace.notes } : delivery;
    try { await saveDelivery(d, !replace); setState((p) => ({ ...p, [row.id]: "saved" })); return true; }
    catch { setState((p) => ({ ...p, [row.id]: "failed" })); return false; }
  };
  const reviewed = rows.filter((x) => isChecked(x) && selectable(x) && (!x.hold || chosen.has(x.id)));
  const saveChosen = () => saveMany(rows.filter((x) => chosen.has(x.id) && selectable(x)));
  const saveMany = async (list) => {
    const unchecked = scans.length ? list.filter((x) => !isChecked(x)).length : 0;
    if (unchecked && !(await confirm({ title: t("importSaveSel"), message: fill(t("scanUnchecked"), [unchecked]), confirmText: t("scanSaveAnyway"), hint: false }))) return;
    setSaving(true);
    let ok = 0, bad = 0;
    for (const r of list) (await saveRow(r, r.delivery)) ? ok++ : bad++;
    setChosen(new Set());
    setSaving(false);
    await onSaved();
    bad ? error(`${t("importSavedN")}: ${ok} · ${t("importFailedN")}: ${bad}`) : success(`${t("importSavedN")}: ${ok}`);
  };
  const replaceRow = async (r) => {
    if (!(await confirm({ title: t("importReplace"), message: t("importReplaceAsk"), confirmText: t("importReplace"), hint: false }))) return;
    if (await saveRow(r, r.delivery, r.replace)) { await onSaved(); success(t("importReplaced")); } else error(t("saveError"));
  };
  // the saved delivery, edited next to the file: update it, and this line of the file is done (it must not be imported as a second copy)
  const saveMerged = async (d, which) => {
    const row = comparing;
    try { await saveDelivery(withScan(row, d), false); } catch { error(t("saveError")); return; }   // the window stays open: nothing typed is lost
    // a note saved as several deliveries: the other parts stay in the list until each one is updated
    if (row.split && row.saved.length > 1) {
      const rest = (list) => list.filter((_, k) => k !== which);
      setRows((rs) => rs.map((x) => (x.id === row.id ? { ...x, saved: rest(x.saved), split: rest(x.split) } : x)));
      setComparing(null);
      await onSaved();
      success(t("mrgSaved"));
      return;
    }
    setState((p) => ({ ...p, [row.id]: "saved" }));
    setChosen((p) => { const n = new Set(p); n.delete(row.id); return n; });
    setComparing(null);
    await onSaved();
    success(t("mrgSaved"));
  };
  const saveEdited = async (d) => {
    const row = editing;
    if (reviewing) {
      const { scanPath, ...rest } = d, l = splitScan(scanPath);      // the page may have been changed in the form
      if (scanPath) setLinks((p) => ({ ...p, [row.id]: { file: l.path, page: l.page } }));
      d = rest;
      const s = totals(d), adh = isAdhesive(d);
      setRows((rs) => rs.map((x) => (x.id === row.id ? { ...x, delivery: d, issues: [], status: "ok", rolls: s.qty, sqm: adh ? 0 : Math.round(s.sqm * 10) / 10, kg: adh ? Math.round(s.nw * 10) / 10 : null } : x)));
      setEditing(null);
      return;
    }
    if (await saveRow(row, d)) { const s = totals(d), adh = isAdhesive(d);
      setRows((rs) => rs.map((x) => (x.id === row.id ? { ...x, delivery: d, rolls: s.qty, sqm: adh ? 0 : Math.round(s.sqm * 10) / 10, kg: adh ? Math.round(s.nw * 10) / 10 : null } : x))); setEditing(null); await onSaved(); success(t("savedOk")); }
    else error(t("saveError"));
  };

  const missEntries = useMemo(() => rows.filter((r) => r.missing?.length && state[r.id] !== "saved" && r.status !== "dup")
    .map((r) => ({ key: r.id, delivery: r.delivery, missing: r.missing, saved: false })), [rows, state]);
  const count = (f) => rows.filter(f).length;
  const th = "border-b border-slate-200 bg-slate-50 px-3 py-2 text-start text-xs font-semibold text-slate-500";
  const td = "border-b border-slate-100 px-3 py-2 align-top text-sm";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4">
        <h3 className="mb-3 text-sm font-bold">{step}</h3>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <Stats items={[[rows.length, t("importFound")], [rows.reduce((a, r) => a + totals(r.delivery).qty, 0), t("rvRolls")], [rows.reduce((a, r) => a + (isAdhesive(r.delivery) ? 0 : totals(r.delivery).sqm), 0), "m²"]]} />
          {scans.length > 0 && toCheck.length > 0 && <button type="button" onClick={() => openReview()} className={`${bigButton} ms-auto`}><FileCheck2 size={20} />{t("rvStart")} ({checkedN} / {toCheck.length})</button>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
          {[["ok", ["ok"], "statusOk"], ["review", ["review", "error"], "statusReview"], ["dup", ["dup"], "statusDup"]].map(([k, st, label]) => count((r) => st.includes(r.status)) > 0 && <span key={k} className={`rounded-full px-3 py-1 ${BADGE[k]}`}>{count((r) => st.includes(r.status))} {t(label)}</span>)}
          <button disabled={saving || uploading || !chosen.size} onClick={saveChosen} className="ms-auto flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-50">{saving && <Spinner size={14} />}{t("importSaveSel")} ({chosen.size})</button>
        </div>
      </div>

      {scans.length > 0 && <button type="button" onClick={() => setTable((v) => !v)} className="w-full p-3 text-sm font-semibold text-sky-700">{lang === "zh" ? (table ? "隐藏明细表" : "显示明细表") : lang === "ar" ? (table ? "إخفاء الجدول" : "عرض الجدول") : table ? "Hide the table" : "Show the table"}</button>}
      {(!scans.length || table) && <>
      {missEntries.length > 0 && <div className="border-b border-slate-100 bg-slate-50/50 p-3 sm:p-4"><MissingSender entries={missEntries} title={`${t("missImportTitle")} (${missEntries.length})`} hint={t("missImportHint")} /></div>}

      <DragScroll axis="x" className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead><tr>
            <th className={th}><input type="checkbox" checked={allOn} onChange={() => setChosen(allOn ? new Set() : new Set(pick.map((r) => r.id)))} /></th>
            {["date", "buyer", "orderNo", "qty", "sqm", "colStatus"].map((k) => <th key={k} className={th}>{t(k)}</th>)}<th className={th} />
          </tr></thead>
          <tbody>
            {rows.map((r) => {
              const st = status(r);
              return (
                <tr key={r.id} onDoubleClick={() => scans.length && openReview(r.id)} className={st === "saved" ? "opacity-60" : ""}>
                  <td className={td}><input type="checkbox" disabled={!selectable(r)} checked={chosen.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td className={`${td} whitespace-nowrap`}>{scans.length > 0 && isChecked(r) && <span className="me-1 font-bold text-emerald-600">✓</span>}{r.delivery.date}</td>
                  <td className={td}>{r.delivery.buyer || "—"}{r.kg != null && <span className="ms-2 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 inline-block whitespace-nowrap">{t("adhShort")}</span>}</td>
                  <td className={`${td} font-mono text-xs`}>{r.delivery.orderNo || "—"}</td>
                  <td className={td}>{r.rolls}{r.paperRolls != null && r.paperRolls !== r.rolls && <span className="text-xs text-red-600"> ({t("paperTotal")} {r.paperRolls})</span>}</td>
                  <td className={`${td} whitespace-nowrap`}>{r.kg != null ? <>{r.kg} kg{r.paperKg != null && Math.abs(r.paperKg - r.kg) > 0.3 && <span className="text-xs text-red-600"> ({t("paperTotal")} {r.paperKg})</span>}</> : r.sqm}{r.paperSqm != null && Math.abs(r.paperSqm - r.sqm) > 0.3 && <span className="text-xs text-red-600"> ({t("paperTotal")} {r.paperSqm})</span>}</td>
                  <td className={td}>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[st]}`}>{st === "saved" && <CheckCircle2 size={12} />}{t(`status_${st}`)}</span>
                    {state[r.id] === "failed" && <span className="ms-2 text-xs text-red-600">{t("saveError")}</span>}
                    {state[r.id] === "saving" && <Spinner size={12} />}
                    {st !== "saved" && <IssueShort row={r} />}
                  </td>
                  <td className={td}><div className="flex flex-col gap-1">{st !== "saved" && r.saved?.length > 0 && <button onClick={() => setComparing(r)} className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700">{t("cmpButton")}</button>}{st !== "saved" && r.replace && <button disabled={state[r.id] === "saving"} onClick={() => replaceRow(r)} className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-600 disabled:opacity-50">{t("importReplace")}</button>}{st !== "saved" && <button onClick={() => setEditing(r)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"><Pencil size={12} />{t("edit")}</button>}</div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DragScroll>
      </>}

      {reviewing && activeRow && (
        <ReviewMode rows={toCheck} activeId={activeRow.id} onActive={setActive} checked={isChecked} onMatch={markChecked} onEdit={setEditing}
          onClose={() => (editing ? setEditing(null) : comparing ? setComparing(null) : setReviewing(false))}
          scan={joinScan(viewOf(activeRow).file, viewOf(activeRow).page)} link={viewOf(activeRow)} onLink={(patch) => setLink(activeRow, patch)} scans={scans} gaps={gaps}
          saveCount={reviewed.length} onSave={() => saveMany(reviewed)} saving={saving || uploading} paused={!!editing || !!comparing} state={state}
          onCompare={setComparing} chosen={chosen} onChoose={toggle} />
      )}

      {comparing && createPortal(
        <div className="relative z-[56]">
          <CompareImport row={comparing} customers={customers} onMerge={saveMerged} onClose={() => setComparing(null)} onReplace={comparing.replace ? () => { const r = comparing; setComparing(null); replaceRow(r); } : null} />
        </div>, document.body
      )}

      {editing && createPortal(
        <div className="relative z-[56]">
        <Modal size="max-w-7xl" title={t("editTitle")} subtitle={`${editing.delivery.date} · ${editing.delivery.orderNo || ""}`} onClose={() => setEditing(null)}>
          <DeliveryForm initial={withScan(editing, editing.delivery)} onSave={saveEdited} onCancel={() => setEditing(null)} customers={customers} />
        </Modal>
        </div>, document.body
      )}
    </section>
  );
}
