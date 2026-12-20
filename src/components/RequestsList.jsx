import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, Trash2 } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { Spinner } from "./Spinner";
import { MissChips } from "./MissingSender";
import { fetchRequests, answerRequest, setRequestStatus, deleteRequest } from "../lib/requestsApi";
import { applyAnswers, rowsText } from "../lib/missing";
import { saveDelivery } from "../lib/api";
import { COLORS, VISCOSITIES, dateText } from "../lib/utils";

// loads the requests (again when the window gets the focus and every minute: the factory answers while the page is open)
export function useRequests() {
  const [state, setState] = useState({ rows: [], loading: true, error: "" });
  const reload = useCallback(async () => {
    try { setState({ rows: await fetchRequests(), loading: false, error: "" }); }
    catch (e) { setState((s) => ({ ...s, loading: false, error: e.message === "NO_TABLE" ? "NO_TABLE" : "LOAD" })); }
  }, []);
  useEffect(() => { reload(); window.addEventListener("focus", reload); const id = setInterval(reload, 60000); return () => { window.removeEventListener("focus", reload); clearInterval(id); }; }, [reload]);
  return { ...state, reload };
}

const BADGE = { open: "bg-amber-50 text-amber-700", answered: "bg-emerald-50 text-emerald-700", applied: "bg-sky-50 text-sky-700", cancelled: "bg-slate-100 text-slate-500" };
const inp = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800";

// the questions of one request: only the missing fields, with a simple control each
function AnswerForm({ req, onDone }) {
  const { t, o } = useI18n();
  const { success, error } = useFeedback();
  const [a, setA] = useState(req.answers || {});
  const [busy, setBusy] = useState(false);
  const has = (f) => req.missing.some((m) => m.field === f);
  const set = (k) => (e) => setA((p) => ({ ...p, [k]: e.target.value }));
  const lines = (f) => { const m = req.missing.find((x) => x.field === f); return m?.rows.length ? ` (${rowsText({ items: req.snapshot.items || [] }, m.rows)})` : ""; };
  const submit = async () => {
    const clean = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, String(v ?? "").trim()]).filter(([, v]) => v));
    if (!Object.keys(clean).length) return error(t("reqNothing"));
    setBusy(true);
    try { await answerRequest(req.id, clean); success(t("reqSent")); onDone(); }
    catch { error(t("saveError")); }
    setBusy(false);
  };
  const showBrand = has("brand") || (has("logo") && a.logo === "Logo");
  return (
    <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
      {has("order") && <label className="text-xs font-medium text-slate-500">{t("miss_order")}<input dir="ltr" className={inp} placeholder={t("reqOrderPh")} value={a.order || ""} onChange={set("order")} /></label>}
      {has("color") && <label className="text-xs font-medium text-slate-500">{t("miss_color")}{lines("color")}<select className={inp} value={a.color || ""} onChange={set("color")}><option value="">{t("reqPick")}</option>{COLORS.map((c) => <option key={c} value={c}>{o(c)}</option>)}</select></label>}
      {has("logo") && <label className="text-xs font-medium text-slate-500">{t("miss_logo")}{lines("logo")}<select className={inp} value={a.logo || ""} onChange={set("logo")}><option value="">{t("reqPick")}</option>{["No Logo", "Logo"].map((c) => <option key={c} value={c}>{o(c)}</option>)}</select></label>}
      {showBrand && <label className="text-xs font-medium text-slate-500">{t("miss_brand")}{lines("brand")}<input className={inp} placeholder={t("reqBrandPh")} value={a.brand || ""} onChange={set("brand")} /></label>}
      {has("viscosity") && <label className="text-xs font-medium text-slate-500">{t("miss_viscosity")}{lines("viscosity")}<select className={inp} value={a.viscosity || ""} onChange={set("viscosity")}><option value="">{t("reqPick")}</option>{VISCOSITIES.map((c) => <option key={c} value={c}>{o(c)}</option>)}</select></label>}
      {has("thickness") && <label className="text-xs font-medium text-slate-500">{t("miss_thickness")} (mic){lines("thickness")}<input dir="ltr" inputMode="decimal" className={inp} value={a.thickness || ""} onChange={set("thickness")} /></label>}
      <label className="text-xs font-medium text-slate-500 sm:col-span-2">{t("reqComment")}<input className={inp} value={a.comment || ""} onChange={set("comment")} /></label>
      <div className="sm:col-span-2"><button disabled={busy} onClick={submit} className="flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{busy && <Spinner size={14} />}{t("reqSubmit")}</button></div>
    </div>
  );
}

// requests: from useRequests().  list = the saved deliveries (office side: needed to apply an answer).  canManage = owner / admin / editor.
export default function RequestsList({ requests, loading, error, reload, list = [], canManage = false, canDelete = false, onApplied, guest = false }) {
  const { t, o, lang } = useI18n();
  const { success, error: fail, confirm } = useFeedback();
  const [open, setOpen] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState(null);

  const rows = requests.filter((r) => showDone || r.status === "open" || r.status === "answered");
  if (error) return <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{t(error === "NO_TABLE" ? "reqNoTable" : "reqLoadError")}</p>;
  if (loading) return <div className="p-8 text-center"><Spinner size={22} /></div>;

  const apply = async (r) => {
    const d = list.find((x) => x.id === r.deliveryId);
    if (!d) return fail(t("reqNoDelivery"));
    const { delivery, changed } = applyAnswers(d, r.missing, r.answers || {});
    if (!changed) return fail(t("reqNothingApplied"));
    setBusy(r.id);
    try { await saveDelivery(delivery, false); await setRequestStatus(r.id, "applied"); await onApplied?.(); await reload(); success(t("reqApplyDone")); }
    catch (e) { fail(e.message === "CONFLICT" ? t("conflict") : t("saveError")); }
    setBusy(null);
  };
  const finish = async (r) => { try { await setRequestStatus(r.id, "applied"); await reload(); } catch { fail(t("saveError")); } };
  const remove = async (r) => {
    if (!(await confirm({ title: t("delete"), message: t("reqDeleteAsk"), confirmText: t("yesDelete"), danger: true }))) return;
    try { await deleteRequest(r.id); await reload(); success(t("reqDeleted")); } catch { fail(t("onlyAdmin")); }
  };

  const answerLine = (r) => Object.entries(r.answers || {}).filter(([k]) => k !== "comment").map(([k, v]) => `${t(`miss_${k}`)}: ${["color", "logo", "viscosity"].includes(k) ? o(v) : v}`).join(" · ");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2 text-slate-500"><input type="checkbox" className="h-4 w-4 accent-sky-600" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />{t("reqShowDone")}</label>
        <button onClick={reload} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><RefreshCw size={13} />{t("reqRefresh")}</button>
      </div>
      {!rows.length && <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-400">{t("reqNone")}</p>}
      {rows.map((r) => {
        const s = r.snapshot || {};
        const entry = { delivery: { items: s.items || [] }, missing: r.missing };
        return (
          <article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{s.invoice ? `Delivery ${s.invoice}` : r.label}</p>
                <p className="text-sm text-slate-500">{s.date ? dateText(s.date, lang) : ""}{s.buyer ? ` · ${s.buyer}` : ""}{s.orderNo && <span className="font-mono text-xs"> · {s.orderNo}</span>}</p>
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[r.status]}`}>{r.status === "open" ? <Clock size={12} /> : <CheckCircle2 size={12} />}{t(`req${r.status[0].toUpperCase()}${r.status.slice(1)}`)}</span>
            </div>
            <MissChips entry={entry} t={t} />
            {!!(s.items || []).length && <p className="mt-2 text-xs text-slate-400" dir="ltr">{s.items.slice(0, 6).map((i) => i.size).join("  ·  ")}{s.items.length > 6 ? `  +${s.items.length - 6}` : ""}</p>}

            {r.answers && <div className="mt-3 rounded-xl bg-emerald-50/60 p-3 text-sm text-slate-700"><b>{t("reqAnswerOf")}:</b> {answerLine(r) || "—"}{r.answers.comment && <p className="mt-1 text-slate-600">“{r.answers.comment}”</p>}</div>}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(r.status === "open" || (r.status === "answered" && (guest || canManage))) && <button onClick={() => setOpen(open === r.id ? null : r.id)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{t("reqAnswer")}</button>}
              {canManage && r.status === "answered" && <button disabled={busy === r.id} onClick={() => apply(r)} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50">{busy === r.id && <Spinner size={12} />}{t("reqApply")}</button>}
              {canManage && r.status === "answered" && <button onClick={() => finish(r)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">{t("reqDone")}</button>}
              {canDelete && <button onClick={() => remove(r)} title={t("delete")} className="ms-auto rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>}
            </div>
            {open === r.id && <AnswerForm req={r} onDone={async () => { setOpen(null); await reload(); }} />}
          </article>
        );
      })}
    </div>
  );
}

// the inbox on its own (the factory user sees only this)
export function RequestsInbox() {
  const { t } = useI18n();
  const q = useRequests();
  return (
    <section>
      <h2 className="text-xl font-bold text-slate-900">{t("reqTitle")}</h2>
      <p className="mb-3 text-sm text-slate-500">{t("reqIntro")}</p>
      <RequestsList {...q} requests={q.rows} guest />
    </section>
  );
}
