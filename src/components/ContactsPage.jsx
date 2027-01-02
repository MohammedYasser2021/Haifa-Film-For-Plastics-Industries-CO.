import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, UserPlus, MessageCircle, Phone, Mail, Globe, MapPin, AlertTriangle, Check, ChevronDown, Copy, Pencil, RotateCcw, X, BadgeCheck } from "lucide-react";
import { COMPANIES, CATS } from "../data/contactsData";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { saveCustomer } from "../lib/api";
import { normName } from "../lib/customers";
import { AR_CAT, AR_ROLE, AR_DESC } from "../lib/arTerms";
import { ZH_DESC, ZH_ROLE, trCountry, flagsOf } from "../lib/contactsI18n";

/* colour per type: soft badge, solid accent (card edge + avatar) */
const TONE = {
  emerald: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "bg-emerald-500", dot: "bg-emerald-500", ring: "ring-emerald-300 border-emerald-300" },
  violet: { badge: "bg-violet-50 text-violet-700 ring-violet-200", bar: "bg-violet-500", dot: "bg-violet-500", ring: "ring-violet-300 border-violet-300" },
  rose: { badge: "bg-rose-50 text-rose-700 ring-rose-200", bar: "bg-rose-500", dot: "bg-rose-500", ring: "ring-rose-300 border-rose-300" },
  sky: { badge: "bg-sky-50 text-sky-700 ring-sky-200", bar: "bg-sky-500", dot: "bg-sky-500", ring: "ring-sky-300 border-sky-300" },
  amber: { badge: "bg-amber-50 text-amber-700 ring-amber-200", bar: "bg-amber-500", dot: "bg-amber-500", ring: "ring-amber-300 border-amber-300" },
  orange: { badge: "bg-orange-50 text-orange-700 ring-orange-200", bar: "bg-orange-500", dot: "bg-orange-500", ring: "ring-orange-300 border-orange-300" },
  slate: { badge: "bg-slate-100 text-slate-600 ring-slate-200", bar: "bg-slate-400", dot: "bg-slate-400", ring: "ring-slate-300 border-slate-300" },
};
const digits = (n) => n.replace(/[^\d]/g, "");
const pretty = (n) => n.replace(/^\+(\d{2})(\d+)/, "+$1 $2");
const webUrl = (w) => (/^https?:/i.test(w) ? w : `https://${w}`);
const fill = (s, ...a) => a.reduce((r, v, i) => r.replace(`{${i}}`, v), s);
const initials = (n) => n.replace(/\(.*?\)/g, "").split(/[\s/–-]+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
const KEY = "contactCatOverrides";
const loadOv = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const saveOv = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch { return false; } };
const catName = (k, lang) => (lang === "zh" ? CATS[k].zh : lang === "ar" ? AR_CAT[k] || CATS[k].en : CATS[k].en);

/* ---- tooltip drawn by the page (not the browser's own title="" box) ---- */
const Tip = ({ text, children, end = false }) => (
  <span className="group/tip relative inline-flex">
    {children}
    <span role="tooltip" className={`pointer-events-none absolute bottom-full z-30 mb-1.5 hidden w-max max-w-[min(16rem,calc(100vw-3rem))] whitespace-normal break-words rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg group-hover/tip:block group-focus-within/tip:block ${end ? "right-0 text-end" : "left-1/2 -translate-x-1/2 text-center"}`} dir="ltr">{text}</span>
  </span>
);

/* ---- dropdown drawn by the page (not the browser's <select>) ---- */
function Pick({ value, onChange, options, className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const cur = options.find((o) => o.value === value) || options[0];
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none hover:bg-slate-50 focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
        <span className="truncate">{cur.label}</span><ChevronDown size={15} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul role="listbox" className="pop-in absolute start-0 top-full z-30 mt-1 max-h-64 min-w-full max-w-[calc(100vw-2rem)] overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {options.map((o) => (
            <li key={o.value}>
              <button type="button" role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm hover:bg-slate-100 ${o.value === value ? "font-semibold text-sky-700" : "text-slate-700"}`}>
                <span className="min-w-0 truncate">{o.label}</span>{o.value === value && <Check size={14} className="shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Person({ p, company, t, lang, copy }) {
  const first = p.n.replace(/\(.*?\)/g, "").trim();
  const subject = encodeURIComponent(fill(t("cx_mailSubject"), company));
  const body = encodeURIComponent(fill(t("cx_mailBody"), first));
  const waText = encodeURIComponent(fill(t("cx_waText"), first));
  const role = p.r ? (lang === "zh" ? ZH_ROLE[p.r] || p.r : lang === "ar" ? AR_ROLE[p.r] || p.r : p.r) : "";
  const { success } = useFeedback();

  // whatsapp:// opens the installed app; if nothing handles it, the browser stays put and we fall back to WhatsApp Web
  const openWA = (e, n) => {
    e.preventDefault();
    const d = digits(n); let left = false;
    const onBlur = () => { left = true; };
    window.addEventListener("blur", onBlur, { once: true });
    success(t("cx_waOpening"));
    window.location.href = `whatsapp://send?phone=${d}&text=${waText}`;
    setTimeout(() => { window.removeEventListener("blur", onBlur); if (!left && !document.hidden) window.open(`https://wa.me/${d}?text=${waText}`, "_blank", "noopener"); }, 1400);
  };

  const CopyBtn = ({ v }) => <Tip text={t("cx_copy")}><button type="button" onClick={() => copy(v)} aria-label={t("cx_copy")} className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"><Copy size={14} /></button></Tip>;
  const rowCls = "group flex items-center gap-1 rounded-lg px-1 py-0.5 hover:bg-slate-50";
  const linkCls = "inline-flex min-w-0 items-center gap-2 text-sm font-medium";

  // mobile number -> the number itself opens WhatsApp; landline -> the number itself dials
  const Num = ({ n, mobile }) => (
    <div className={rowCls}>
      <Tip text={mobile ? t("cx_whatsapp") : t("cx_call")}>
        <a href={mobile ? `whatsapp://send?phone=${digits(n)}&text=${waText}` : `tel:${n}`} onClick={mobile ? (e) => openWA(e, n) : undefined}
          className={`${linkCls} ${mobile ? "text-emerald-700 hover:text-emerald-800" : "text-slate-700 hover:text-sky-700"} hover:underline`} dir="ltr">
          {mobile ? <MessageCircle size={15} className="shrink-0" /> : <Phone size={15} className="shrink-0" />}{pretty(n)}
        </a>
      </Tip>
      <CopyBtn v={n} />
    </div>
  );

  return (
    <div className="py-2.5 first:pt-0 last:pb-0">
      <div className="flex items-baseline gap-2">
        <span className="truncate text-sm font-semibold text-slate-800" dir="auto">{p.n}</span>
        {role && <span className="truncate text-xs text-slate-400">{role}</span>}
      </div>
      <div className="mt-1 space-y-0.5">
        {p.m.map((n) => <Num key={n} n={n} mobile />)}
        {p.t.map((n) => <Num key={n} n={n} />)}
        {p.e.map((e) => (
          <div key={e} className={rowCls}>
            <Tip text={t("cx_email")}>
              <a href={`mailto:${e}?subject=${subject}&body=${body}`} className={`${linkCls} break-all text-sky-700 hover:text-sky-800 hover:underline`} dir="ltr"><Mail size={15} className="shrink-0" />{e}</a>
            </Tip>
            <CopyBtn v={e} />
          </div>
        ))}
      </div>
    </div>
  );
}

const baseName = (n) => n.split(/ [–/] /)[0].replace(/\s*\(.*?\)/g, "").trim();
const suggestCode = (name, taken) => {
  const paren = name.match(/\(([A-Z]{2,6})\)/);
  const words = baseName(name).split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w));
  let code = paren ? paren[1] : words.length === 1 ? words[0].slice(0, 4).toUpperCase() : words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
  const root = code; let i = 2;
  while (taken.has(code)) code = root + i++;
  return code;
};
const findCustomer = (customers, c) => { const k = normName(baseName(c.name)); return k ? customers.find((x) => normName(x.nameEn) === k || normName(x.nameEn) === normName(c.name)) : null; };

/* ---- add a company to the real customers ---- */
function CustomerDialog({ company, customers, onClose, onDone, t }) {
  const { error } = useFeedback();
  const taken = useMemo(() => new Set(customers.map((x) => (x.code || "").toUpperCase()).filter(Boolean)), [customers]);
  const [f, setF] = useState(() => ({ nameEn: baseName(company.name), nameZh: "", code: suggestCode(company.name, taken) }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const codeTaken = f.code && taken.has(f.code.trim().toUpperCase());
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const submit = async (e) => {
    e.preventDefault(); if (busy || codeTaken) return; setBusy(true);
    try { await saveCustomer(f); await onDone(); }
    catch (e2) { error(e2.message === "EXISTS" ? t("customerExists") : t("saveError")); setBusy(false); }
  };
  const inp = "mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100";
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} className="pop-in max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h3 className="text-lg font-semibold text-slate-900">{t("cx_addCustomer")}</h3><p className="mt-0.5 break-words text-sm text-slate-500" dir="auto">{company.name}</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
        </div>
        <p className="text-xs text-slate-500">{t("cx_addCustomerSub")}</p>
        <label className="block text-xs font-medium text-slate-500">{t("nameEn")}<input required autoFocus className={inp} value={f.nameEn} onChange={set("nameEn")} /></label>
        <label className="block text-xs font-medium text-slate-500">{t("nameZh")}<input className={inp} value={f.nameZh} onChange={set("nameZh")} /></label>
        <label className="block text-xs font-medium text-slate-500">{t("code")}<input className={`${inp} font-mono uppercase ${codeTaken ? "border-red-300" : ""}`} value={f.code} onChange={set("code")} placeholder="TBB" /></label>
        <p className={`text-xs ${codeTaken ? "text-red-600" : "text-slate-400"}`}>{codeTaken ? t("cx_codeTaken") : t("cx_codeHint")}</p>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
          <button disabled={busy || codeTaken || !f.nameEn.trim()} className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40">{t("save")}</button>
        </div>
      </form>
    </div>
  );
}

/* ---- type chooser: pick, then Save ---- */
function TypeDialog({ company, saved, onSave, onReset, onClose, t, lang }) {
  const current = saved || company.cat;
  const [sel, setSel] = useState(current);
  const needsConfirm = company.chk && !saved;
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const canSave = sel !== current || needsConfirm;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pop-in max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6" role="dialog" aria-modal="true">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-slate-900">{t("cx_chooseType")}</h3>
            <p className="mt-0.5 break-words text-sm text-slate-500" dir="auto">{company.name}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t("cx_chooseTypeSub")}</p>
        <div className="mt-3 grid gap-2" role="radiogroup">
          {Object.entries(CATS).map(([k, v]) => {
            const on = sel === k;
            return (
              <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setSel(k)}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-start transition ${on ? `ring-2 ${TONE[v.color].ring} bg-slate-50` : "border-slate-200 hover:bg-slate-50"}`}>
                <span className={`h-3 w-3 shrink-0 rounded-full ${TONE[v.color].dot}`} />
                <span className="flex-1 text-sm font-medium text-slate-800">{catName(k, lang)}</span>
                {k === company.cat && <span className="text-[11px] text-slate-400">{t("cx_original")}</span>}
                {on && <Check size={16} className="text-sky-600" />}
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {saved && <button onClick={onReset} className="me-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"><RotateCcw size={13} />{t("cx_reset")}</button>}
          <div className="ms-auto flex gap-2">
            <button onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
            <button autoFocus disabled={!canSave} onClick={() => onSave(sel)} className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-40">{t("save")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Company({ c, kind, saved, onEdit, onAdd, customer, t, lang, copy }) {
  const tone = TONE[CATS[kind].color];
  const unconfirmed = c.chk && !saved;
  const desc = c.desc ? (lang === "zh" ? ZH_DESC[c.desc] || c.desc : lang === "ar" ? AR_DESC[c.desc] || c.desc : c.desc) : "";
  const ghost = "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700";
  return (
    <article className="group/card flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:shadow-md sm:h-[24rem] sm:p-5">
      <header className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:h-10 sm:w-10 ${tone.badge} ring-1`}>{initials(c.name)}</span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[15px] font-bold leading-snug text-slate-900" dir="auto">{c.name}</h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span><span className="me-1">{flagsOf(c.country)}</span>{trCountry(c.country, lang)}</span>
            <span className="inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />{catName(kind, lang)}</span>
            {unconfirmed
              ? <Tip text={t("cx_unconfirmed")}><span className="inline-flex items-center text-amber-500"><AlertTriangle size={13} /></span></Tip>
              : saved && <Tip text={t("cx_confirmed")}><span className="inline-flex items-center text-emerald-500"><BadgeCheck size={14} /></span></Tip>}
          </div>
        </div>
        <Tip end text={t("cx_changeType")}><button onClick={onEdit} aria-label={t("cx_changeType")} className={ghost}><Pencil size={14} /></button></Tip>
      </header>

      {desc && <p className="mt-3 overflow-hidden text-sm leading-relaxed text-slate-500" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }} dir="auto">{desc}</p>}

      {/* fixed card height: the people list scrolls inside the card when it is long */}
      <div className="mt-4 max-h-80 min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto border-t border-slate-100 pe-1 pt-3 [scrollbar-width:thin] sm:max-h-none">
        {c.people.length === 0 && <p className="py-2 text-center text-xs text-slate-400">{t("cx_noPeople")}</p>}
        {c.people.map((p, i) => <Person key={i} p={p} company={c.name} t={t} lang={lang} copy={copy} />)}
      </div>

      <footer className="mt-3 flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 sm:mt-0">
        {customer
          ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600"><BadgeCheck size={14} />{t("cx_isCustomer")}{customer.code && <span className="font-mono opacity-70">· {customer.code}</span>}</span>
          : <button onClick={onAdd} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50"><UserPlus size={14} />{t("cx_addCustomer")}</button>}
        <div className="ms-auto flex items-center">
          {c.addr && <Tip end text={c.addr}><a className={ghost} target="_blank" rel="noreferrer" aria-label={c.addr} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name + " " + c.addr)}`}><MapPin size={15} /></a></Tip>}
          {c.web && <Tip end text={c.web}><a className={ghost} target="_blank" rel="noreferrer" aria-label={c.web} href={webUrl(c.web)}><Globe size={15} /></a></Tip>}
        </div>
      </footer>
    </article>
  );
}

export default function ContactsPage({ customers = [], onCustomersChanged }) {
  const { t, lang } = useI18n();
  const { success, error } = useFeedback();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [country, setCountry] = useState("all");
  const [onlyCheck, setOnlyCheck] = useState(false);
  const [ov, setOv] = useState(loadOv);
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(null);
  const catOf = (c) => ov[c.id] || c.cat;

  const commit = (next, okMsg) => { if (saveOv(next)) { setOv(next); setEditing(null); success(okMsg); } else error(t("exportError")); };
  const onSave = (c, v) => commit({ ...ov, [c.id]: v }, t("cx_saved"));
  const onReset = (c) => { const n = { ...ov }; delete n[c.id]; commit(n, t("cx_resetDone")); };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); success(`${t("cx_copied")}: ${text}`); }
    catch { error(t("exportError")); }
  };

  const countries = useMemo(() => [...new Set(COMPANIES.flatMap((c) => c.country.split(" / ")))].sort(), []);
  const counts = useMemo(() => { const o = { all: COMPANIES.length }; COMPANIES.forEach((c) => { const k = ov[c.id] || c.cat; o[k] = (o[k] || 0) + 1; }); return o; }, [ov]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return COMPANIES.filter((c) => {
      const k = ov[c.id] || c.cat;
      if (cat !== "all" && k !== cat) return false;
      if (country !== "all" && !c.country.split(" / ").includes(country)) return false;
      if (onlyCheck && !(c.chk && !ov[c.id])) return false;
      if (!s) return true;
      const zh = lang === "zh";
      return JSON.stringify([c.name, c.desc, zh && ZH_DESC[c.desc], lang === "ar" && [AR_DESC[c.desc], AR_CAT[k]], c.addr, c.web, c.country, c.people, CATS[k].en, CATS[k].zh]).toLowerCase().includes(s);
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [q, cat, country, onlyCheck, ov, lang]);

  const chip = (k, label, dot) => (
    <button key={k} onClick={() => setCat(k)} className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 transition ${cat === k ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
      {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}{label} <span className="opacity-60">{counts[k] || 0}</span>
    </button>
  );
  const countryOpts = [{ value: "all", label: t("cx_allCountries") }, ...countries.map((c) => ({ value: c, label: `${flagsOf(c)} ${trCountry(c, lang)}`.trim() }))];
  const unconfirmedCount = COMPANIES.filter((c) => c.chk && !ov[c.id]).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-full sm:basis-56">
            <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("cx_search")} className="w-full rounded-lg border border-slate-200 py-2 pe-3 ps-9 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100" />
          </div>
          <Pick value={country} onChange={setCountry} options={countryOpts} className="w-full sm:w-52" />
          <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="shrink-0" checked={onlyCheck} onChange={(e) => setOnlyCheck(e.target.checked)} />{t("cx_needsReview")} <span className="opacity-60">{unconfirmedCount}</span></label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {chip("all", t("cx_all"))}
          {Object.entries(CATS).map(([k, v]) => chip(k, catName(k, lang), TONE[v.color].dot))}
        </div>
      </div>

      <p className="break-words text-xs text-slate-500">{fill(t("cx_count"), String(list.length))}{unconfirmedCount > 0 && <> · <AlertTriangle size={12} className="inline text-amber-500" /> {t("cx_guessedNote")}</>}</p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {list.map((c) => <Company key={c.id} c={c} kind={catOf(c)} saved={ov[c.id]} onEdit={() => setEditing(c)} onAdd={() => setAdding(c)} customer={findCustomer(customers, c)} t={t} lang={lang} copy={copy} />)}
      </div>
      {list.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">{t("cx_noMatch")}</div>}

      {adding && <CustomerDialog company={adding} customers={customers} t={t} onClose={() => setAdding(null)} onDone={async () => { await onCustomersChanged?.(); setAdding(null); success(t("cx_customerAdded")); }} />}
      {editing && <TypeDialog company={editing} saved={ov[editing.id]} t={t} lang={lang} onClose={() => setEditing(null)} onSave={(v) => onSave(editing, v)} onReset={() => onReset(editing)} />}
    </div>
  );
}
