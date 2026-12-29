import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, Lock, Zap, Tag, Pencil, Check, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { fill } from "../lib/production";
import CustomerPicker from "./CustomerPicker";
import { Spinner } from "./Spinner";
import ColorInput from "./ColorInput";
import { LOGOS, VISCOSITY_OPTIONS, CURRENCIES, SUPPLIER, emptyItem, itemSqm, itemTotal, totals, plain, money, num, logoBase, logoBrand, logoFull, makeLogo, isOther, otherLabel, isAdhesive, isRealDate } from "../lib/utils";
import ScanPane from "./ScanPane";
import { parseQuickLines, parseWeights } from "../lib/checks";

const base = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-sky-500 focus:ring-4 focus:ring-sky-100";

// NOTE: these are defined OUTSIDE the form component so they keep their identity between renders (fixes the focus-loss bug)
function Field({ label, children, className = "" }) {
  return <label className={`block ${className}`}><span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>{children}</label>;
}
function Select({ value, options, onChange, render = (x) => x }) {
  return <select className={base} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((x) => <option key={x} value={x}>{render(x)}</option>)}</select>;
}
// ---- Logo: dropdown (Logo / No Logo) + a small popover to type the brand name -> stored as "Logo:Brand" ----
// Brands typed before are remembered on this device and offered as chips (keeps the spelling the same: "Cladding PRO", not "cladding pro").
const BRAND_KEY = "deliveryLogoBrands";
let knownBrands = (() => { try { const a = JSON.parse(localStorage.getItem(BRAND_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } })();
const rememberBrand = (b) => {
  const v = String(b || "").trim();
  if (!v) return;
  knownBrands = [v, ...knownBrands.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 30);
  try { localStorage.setItem(BRAND_KEY, JSON.stringify(knownBrands)); } catch { /* storage may be blocked: the chips just are not kept */ }
};
const POP_W = 272, POP_H = 210;

function BrandPopover({ anchor, value, onChange, onClose, extra }) {
  const { t } = useI18n();
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  // fixed position under the field (or above it when there is no room); follows the page while it scrolls / resizes
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom > POP_H + 16;
      const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - POP_W - 8));
      setPos({ left, top: below ? r.bottom + 10 : r.top - 10, up: !below, arrow: Math.min(POP_W - 24, Math.max(14, r.left + 22 - left)) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [anchor]);
  useEffect(() => {
    const down = (e) => { if (!box.current?.contains(e.target) && !anchor.current?.contains(e.target)) onClose(); };
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("touchstart", down); };
  }, [anchor, onClose]);

  const typed = value.trim().toLowerCase();
  const chips = [...new Set([...extra, ...knownBrands])].filter((b) => b.toLowerCase() !== typed && (!typed || b.toLowerCase().includes(typed))).slice(0, 8);
  if (!pos) return null;
  return createPortal(
    <div ref={box} role="dialog" aria-label={t("brandTitle")}
      style={{ position: "fixed", left: pos.left, top: pos.top, width: POP_W, zIndex: 80, transform: pos.up ? "translateY(-100%)" : undefined }}
      className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <span aria-hidden style={{ left: pos.arrow }} className={`absolute h-3 w-3 -translate-x-1/2 rotate-45 border-slate-200 bg-white ${pos.up ? "-bottom-1.5 border-b border-r" : "-top-1.5 border-l border-t"}`} />
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Tag size={13} className="text-sky-600" />{t("brandTitle")}</div>
      <div className="relative">
        <input autoFocus type="text" value={value} maxLength={40} placeholder={t("brandPlaceholder")} className={`${base} pe-8`}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onClose(); } }} />
        {value && <button type="button" title={t("brandClear")} onClick={() => onChange("")} className="absolute inset-y-0 end-2 flex items-center text-slate-300 hover:text-slate-500"><X size={14} /></button>}
      </div>
      {chips.length > 0 && (
        <div className="mt-2">
          <div className="mb-1 text-[11px] text-slate-400">{t("brandRecent")}</div>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((b) => <button key={b} type="button" onClick={() => { onChange(b); onClose(); }} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700">{b}</button>)}
          </div>
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] leading-snug text-slate-400">{t("brandHint")}</span>
        <button type="button" onClick={onClose} className="flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"><Check size={12} />{t("brandDone")}</button>
      </div>
    </div>, document.body);
}

function LogoField({ value, onChange, mixed, render, brands = [] }) {
  const { t } = useI18n();
  const isLogo = !mixed && logoBase(value) === "Logo";
  const brand = logoBrand(value);
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const close = () => { rememberBrand(brand); setOpen(false); };
  const closeRef = useRef(close); closeRef.current = close;
  return (
    <div ref={anchor}>
      <Select value={mixed ? "" : logoBase(value)} options={mixed ? ["", ...LOGOS] : LOGOS} render={render}
        onChange={(v) => { onChange(makeLogo(v, "")); setOpen(v === "Logo"); }} />
      {isLogo && (
        <button type="button" onClick={() => (open ? close() : setOpen(true))}
          className={`mt-1.5 flex w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-start text-xs transition ${brand.trim() ? "border-sky-200 bg-sky-50 font-medium text-sky-800 hover:bg-sky-100" : "border-dashed border-slate-300 text-slate-400 hover:border-sky-300 hover:text-sky-600"}`}>
          <Tag size={12} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{brand.trim() || t("brandAdd")}</span>
          <Pencil size={11} className="shrink-0 opacity-50" />
        </button>
      )}
      {open && isLogo && <BrandPopover anchor={anchor} value={brand} extra={brands} onChange={(b) => onChange(makeLogo("Logo", b))} onClose={() => closeRef.current()} />}
    </div>
  );
}
function NumInput({ value, onChange, suffix, placeholder, field }) {
  return (
    <div className="relative">
      <input type="number" min="0" step="any" inputMode="decimal" data-field={field} className={`${base} ${suffix ? "pr-12" : ""}`} value={value} placeholder={placeholder}
        onWheel={(e) => e.currentTarget.blur()} onChange={(e) => onChange(e.target.value)} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">{suffix}</span>}
    </div>
  );
}

const untouched = (d) => d.items.length === 1 && !num(d.items[0].width) && !num(d.items[0].length) && !num(d.items[0].qty);

export default function DeliveryForm({ initial, onSave, onCancel, customers = [] }) {
  const { t, o, c } = useI18n();
  const { confirm } = useFeedback();
  const [d, setD] = useState(() => {
    const c = structuredClone(initial);
    c.items = c.items.map((i) => ({ ...i, logo: logoFull(i.logo) }));   // "Logo:Brand" keeps its brand
    const code = customers.find((x) => x.id === c.customerId)?.code;
    if (!c.orderNo && code && !c.createdAt) c.orderNo = `HF${code}`;   // e.g. duplicated delivery keeps its prefix
    return c;
  });
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState("");
  const [quickBad, setQuickBad] = useState([]);
  const [wtxt, setWtxt] = useState("");       // Adhesive Film: the weights pasted / typed (gross net gross net ...)
  const [wmsg, setWmsg] = useState(null);      // { ok, text } result of the last "Add rolls"
  const [fullRolls, setFullRolls] = useState(false);
  const T = totals(d);
  const listRef = useRef(null);       // the scrolling area of the form
  const scrollToId = useRef(null);    // id of the row that "Add row" just created
  // color, logo, viscosity, thickness and unit price are usually the same for the whole invoice: one field that fills every row
  const usedBrands = [...new Set(d.items.map((i) => logoBrand(i.logo).trim()).filter(Boolean))];   // brands already typed on other rows of this note
  const common = (k) => (d.items.length && d.items.every((i) => String(i[k]) === String(d.items[0][k])) ? d.items[0][k] : "");
  const setAll = (k, v) => setD((p) => ({ ...p, items: p.items.map((i) => ({ ...i, [k]: v })) }));
  // choosing a customer fills "HF" + its code; whatever the user typed after the prefix (the date) is kept
  const pickCustomer = (v) => setD((p) => {
    const next = { ...p, ...v };
    const code = customers.find((x) => x.id === v.customerId)?.code;
    if (code) {
      const oldCode = customers.find((x) => x.id === p.customerId)?.code;
      const oldPrefix = oldCode ? `HF${oldCode}` : "";
      const prefix = `HF${code}`;
      const cur = p.orderNo || "";
      if (!cur || cur === "HF") next.orderNo = prefix;
      else if (oldPrefix && cur.startsWith(oldPrefix)) next.orderNo = prefix + cur.slice(oldPrefix.length);
    }
    return next;
  });
  const up = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const adhesive = isAdhesive(d);
  // Adhesive Film: a note has ONE size / thickness / price and dozens of rolls, so the rolls are shown as a compact list of weights (the full card of every roll is one click away)
  const sameSpec = ["thickness", "color", "logo", "viscosity", "price"].every((k) => d.items.every((i) => String(i[k] ?? "") === String(d.items[0]?.[k] ?? "")));
  const compact = adhesive && sameSpec && !fullRolls;
  const saved = !!d.createdAt;   // the type of a SAVED delivery can be changed too, but only after a confirmation (the totals change)
  const changeKind = async (v) => {
    if (v === (adhesive ? "adhesive" : "regular")) return;
    if (saved && !(await confirm({ title: t("typeChangeTitle"), message: t(v === "adhesive" ? "typeChangeToAdh" : "typeChangeToReg"), hint: false, confirmText: t("typeChangeOk") }))) return;
    setKind(v);
  };
  // regular <-> Adhesive Film: every row keeps its spec / width / meters / rolls; adhesive rows also get Gross / Net weight
  // the notes of an imported note often say "G.W 2149.5 kg / N.W 2045.5 kg": a delivery with ONE row gets those weights when it is turned into Adhesive Film
  const kgInNotes = (notes) => {
    const pick = (re) => { const m = String(notes || "").match(re); const v = m ? Number(m[1].replace(/,/g, "")) : NaN; return Number.isFinite(v) && v > 0 ? String(v) : ""; };
    return { gw: pick(/\bG\.?\s?W\.?\s*[:=]?\s*([\d][\d,]*\.?\d*)\s*kg/i), nw: pick(/\bN\.?\s?W\.?\s*[:=]?\s*([\d][\d,]*\.?\d*)\s*kg/i) };
  };
  const setKind = (kind) => setD((p) => ({
    ...p, kind, ...(kind === "adhesive" ? { measure: "other", unitName: "kg", measureTotal: "" } : { measure: "m", unitName: "", measureTotal: "" }),
    items: p.items.map((i, _x, all) => (kind === "adhesive" ? { ...i, adh: true, gw: i.gw ?? (all.length === 1 ? kgInNotes(p.notes).gw : ""), nw: i.nw ?? (all.length === 1 ? kgInNotes(p.notes).nw : "") } : (({ adh, gw, nw, ...r }) => r)(i))),
  }));
  const upItem = (id, k, v) => setD((p) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, [k]: v } : i)) }));
  const delItem = (id) => setD((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
  const addItem = () => {
    const row = emptyItem();
    scrollToId.current = row.id;
    setD((p) => {
      const l = p.items.at(-1);
      return { ...p, items: [...p.items, { ...row, ...(isAdhesive(p) && { adh: true, gw: "", nw: "" }), ...(l && { color: l.color, logo: l.logo, viscosity: l.viscosity, thickness: l.thickness, price: l.price, ...(isAdhesive(p) && { width: l.width, length: l.length, qty: "1" }) }) }] };
    });
  };
  // after "Add row": scroll down to the new row and put the cursor in its Width field, ready to type
  useEffect(() => {
    const id = scrollToId.current;
    if (!id) return;
    scrollToId.current = null;
    const el = listRef.current?.querySelector(`[data-item="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    (el.querySelector('[data-field="width"]') || el.querySelector('[data-field="gw"]'))?.focus({ preventScroll: true });
  }, [d.items.length]);
  // 4) "1295x1000 14" lines -> rows; they take thickness / price / color / ... from the last row
  const addQuick = () => {
    const { items, bad } = parseQuickLines(quick);
    setQuickBad(bad);
    setQuick(bad.join("\n"));
    if (!items.length) return;
    setD((p) => {
      const l = p.items.at(-1);
      const spec = l ? { color: l.color, logo: l.logo, viscosity: l.viscosity, thickness: l.thickness, price: l.price } : {};
      const made = items.map((x) => ({ ...emptyItem(), ...(isAdhesive(p) && { adh: true, gw: "", nw: "" }), ...spec, ...x }));
      return { ...p, items: untouched(p) ? made : [...p.items, ...made] };
    });
  };
  // Adhesive Film: paste the weights of ALL the rolls ("gross net gross net ...") -> one row per roll with the size / thickness / price of the first row; rows without any weight are replaced
  const addWeights = () => {
    const { rolls, odd, swapped } = parseWeights(wtxt);
    if (odd) return setWmsg({ ok: false, text: fill(t("rollsOdd"), odd) });
    if (!rolls.length) return setWmsg({ ok: false, text: t("rollsNone") });
    setD((p) => {
      const l = p.items[0] || emptyItem();
      const spec = { color: l.color, logo: l.logo, viscosity: l.viscosity, thickness: l.thickness, price: l.price, width: l.width, length: l.length };
      const made = rolls.map((r) => ({ ...emptyItem(), adh: true, ...spec, qty: "1", gw: String(r.gw), nw: String(r.nw) }));
      return { ...p, items: [...p.items.filter((i) => num(i.gw) || num(i.nw)), ...made] };
    });
    const g = rolls.reduce((s, r) => s + r.gw, 0), n = rolls.reduce((s, r) => s + r.nw, 0), r1 = (x) => Math.round(x * 10) / 10;
    setWmsg({ ok: !swapped, text: `${fill(t("rollsAdded"), rolls.length, r1(g), r1(n))}${swapped ? ` ${fill(t("rollsSwapped"), swapped)}` : ""}` });
    setWtxt("");
  };
  const submit = async () => {
    const ok = isRealDate(d.date) && d.buyer.trim() && d.items.length && d.items.every((i) => num(i.width) && num(i.length) && num(i.qty) && (!adhesive || num(i.nw)));   // thickness and price may be added later; Adhesive Film: the net weight is what is priced
    if (!ok) return setErr(true);
    setBusy(true);
    const code = customers.find((x) => x.id === d.customerId)?.code || "";
    let order = d.orderNo.trim().toUpperCase();
    if (order === "HF" || order === `HF${code.toUpperCase()}`) order = "";   // only the auto-filled prefix = no order number
    try { await onSave({ ...d, buyer: d.buyer.trim(), orderNo: order, items: d.items.map((i) => ({ ...i, logo: logoFull(i.logo) })) }); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div ref={listRef} className="min-w-0 flex-1 lg:overflow-y-auto space-y-6 bg-slate-50/60 px-4 py-4 sm:px-6 sm:py-5">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("supplier")} className="lg:col-span-2">
              <div className="relative"><input className={`${base} bg-slate-100 pr-9 text-slate-500`} value={SUPPLIER} disabled /><Lock size={14} className="absolute right-3 top-3 text-slate-400" /></div>
            </Field>
            <Field label={t("date")}><input type="date" className={base} value={d.date} onChange={(e) => up("date", e.target.value)} /></Field>
            <Field label={t("currency")}><Select value={d.currency} options={CURRENCIES} render={c} onChange={(v) => setD((p) => ({ ...p, currency: v }))} /></Field>
            <div className="lg:col-span-2"><span className="mb-1 block text-xs font-medium text-slate-500">{t("buyer")}</span><CustomerPicker customers={customers} buyer={d.buyer} customerId={d.customerId} onChange={pickCustomer} inputClass={base} /></div>
            <Field label={t("orderNo")} className="lg:col-span-2"><input className={`${base} font-mono tracking-wide`} value={d.orderNo} onChange={(e) => up("orderNo", e.target.value.toUpperCase())} placeholder="HFTBB20261101" /></Field>
          </div>
          <p className="mt-2 text-xs text-slate-400">{t("orderHint")}</p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-700">{t("allRowsTitle")}</h3>
          <p className="mb-3 mt-1 text-xs text-slate-400">{t("allRowsHint")}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("color")}><ColorInput className={base} label={t("color")} value={common("color")} placeholder={d.items.every((i) => i.color === d.items[0]?.color) ? "" : t("mixed")} render={o} onChange={(v) => setAll("color", v)} /></Field>
            <Field label={t("logo")}><LogoField brands={usedBrands} value={common("logo")} mixed={common("logo") === ""} render={(x) => (x ? o(x) : t("mixed"))} onChange={(v) => setAll("logo", v)} /></Field>
            <Field label={t("viscosity")}><Select value={common("viscosity")} options={VISCOSITY_OPTIONS} render={(x) => (x ? o(x) : "—")} onChange={(v) => setAll("viscosity", v)} /></Field>
            <Field label={t("thickness")}><NumInput value={common("thickness")} suffix="mic" placeholder="35" onChange={(v) => setAll("thickness", v)} /></Field>
            {["width", "length", "qty"].map((k) => (
              <Field key={k} label={t(k)}><NumInput value={common(k)} suffix={k === "qty" ? t("roll") : t("meter")} placeholder={common(k) === "" && d.items.some((i) => num(i[k])) ? t("mixed") : ""} onChange={(v) => setAll(k, v)} /></Field>
            ))}
            <Field label={adhesive ? t("priceKg") : t("price")}><NumInput value={common("price")} suffix={adhesive ? `${d.currency}/kg` : d.currency} onChange={(v) => setAll("price", v)} /></Field>
          </div>
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t("deliveryType")}><Select value={adhesive ? "adhesive" : "regular"} options={["regular", "adhesive"]} render={(x) => (x === "adhesive" ? t("typeAdhesive") : t("typeRegular"))} onChange={changeKind} /></Field>
              {!adhesive && <Field label={t("unitLabel")}><Select value={d.measure || "m"} options={["m", "other"]} render={(x) => (x === "other" ? t("unitOther") : t("unitM"))} onChange={(v) => up("measure", v)} /></Field>}
              {!adhesive && isOther(d) && <Field label={t("unitName")}><input className={base} value={d.unitName || ""} placeholder="kg" onChange={(e) => up("unitName", e.target.value)} /></Field>}
            </div>
            <p className="mt-2 text-xs text-slate-400">{adhesive ? t("typeAdhesiveHint") : t("otherHint")}{saved ? ` ${t("typeChangeHint")}` : ""}</p>
          </div>
        </section>

        {adhesive ? (
          <section className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 p-4">
            <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-sky-800"><Zap size={15} />{t("rollsPasteTitle")}</h3>
            <p className="mb-2 text-xs text-slate-500">{t("rollsPasteHint")}</p>
            <div className="flex items-start gap-2">
              <textarea rows={3} className={`${base} font-mono`} value={wtxt} placeholder="70 66  69 65  71.5 67.5" onChange={(e) => { setWtxt(e.target.value); setWmsg(null); }} />
              <button type="button" onClick={addWeights} disabled={!wtxt.trim()} className="shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50">{t("rollsAdd")}</button>
            </div>
            {wmsg && <p className={`mt-2 text-xs ${wmsg.ok ? "text-emerald-700" : "text-red-600"}`}>{wmsg.text}</p>}
          </section>
        ) : (
        <section className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 p-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-sky-800"><Zap size={15} />{t("quickTitle")}</h3>
          <p className="mb-2 text-xs text-slate-500">{t("quickHint")}</p>
          <div className="flex items-start gap-2">
            <textarea rows={2} className={`${base} font-mono`} value={quick} placeholder={t("quickPlaceholder")}
              onChange={(e) => setQuick(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addQuick(); } }} />
            <button type="button" onClick={addQuick} className="shrink-0 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700">{t("quickAdd")}</button>
          </div>
          {quickBad.length > 0 && <p className="mt-2 text-xs text-red-600">{t("quickBad")}: {quickBad.join(" | ")}</p>}
        </section>
        )}

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700">{t("rows")}</h3>
            <button onClick={addItem} className="flex items-center gap-1 rounded-lg bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 transition hover:bg-sky-100"><Plus size={16} />{t("addRow")}</button>
          </div>
          {adhesive && (sameSpec
            ? <button type="button" onClick={() => setFullRolls((v) => !v)} className="text-xs font-medium text-sky-700 hover:underline">{fullRolls ? t("rollsCompact") : t("rollsFull")}</button>
            : <p className="text-xs text-amber-700">{t("rollsDiffer")}</p>)}
          {compact && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <div className="grid min-w-[38rem] grid-cols-[2.5rem_1fr_1fr_5rem_1fr_1fr_2.25rem] items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>#</span><span>{t("width")}</span><span>{t("length")}</span><span>{t("qty")}</span><span>{t("grossWeight")}</span><span>{t("netWeight")}</span><span />
              </div>
              {d.items.map((i, idx) => (
                <div key={i.id} data-item={i.id} className="grid min-w-[38rem] grid-cols-[2.5rem_1fr_1fr_5rem_1fr_1fr_2.25rem] items-center gap-2 border-b border-slate-50 px-3 py-1.5 last:border-0">
                  <span className="text-xs text-slate-400">{idx + 1}</span>
                  <NumInput field="width" value={i.width} onChange={(v) => upItem(i.id, "width", v)} />
                  <NumInput value={i.length} onChange={(v) => upItem(i.id, "length", v)} />
                  <NumInput value={i.qty} onChange={(v) => upItem(i.id, "qty", v)} />
                  <NumInput field="gw" value={i.gw ?? ""} suffix="kg" onChange={(v) => upItem(i.id, "gw", v)} />
                  <NumInput value={i.nw ?? ""} suffix="kg" onChange={(v) => upItem(i.id, "nw", v)} />
                  {d.items.length > 1 ? <button type="button" onClick={() => delItem(i.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button> : <span />}
                </div>
              ))}
            </div>
          )}
          {!compact && d.items.map((i, idx) => (
            <div key={i.id} data-item={i.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t("item")} {idx + 1}</span>
                {d.items.length > 1 && <button onClick={() => delItem(i.id)} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Field label={t("color")}><ColorInput className={base} label={t("color")} value={i.color} render={o} onChange={(v) => upItem(i.id, "color", v)} /></Field>
                <Field label={t("logo")}><LogoField brands={usedBrands} value={i.logo} render={o} onChange={(v) => upItem(i.id, "logo", v)} /></Field>
                <Field label={t("viscosity")}><Select value={i.viscosity} options={VISCOSITY_OPTIONS} render={(x) => (x ? o(x) : "—")} onChange={(v) => upItem(i.id, "viscosity", v)} /></Field>
                <Field label={t("thickness")}><NumInput value={i.thickness} suffix="mic" placeholder="35" onChange={(v) => upItem(i.id, "thickness", v)} /></Field>
                <Field label={t("width")}><NumInput field="width" value={i.width} suffix={t("meter")} onChange={(v) => upItem(i.id, "width", v)} /></Field>
                <Field label={t("length")}><NumInput value={i.length} suffix={t("meter")} onChange={(v) => upItem(i.id, "length", v)} /></Field>
                <Field label={t("qty")}><NumInput value={i.qty} suffix={t("roll")} onChange={(v) => upItem(i.id, "qty", v)} /></Field>
                {adhesive && <Field label={t("grossWeight")}><NumInput value={i.gw ?? ""} suffix="kg" onChange={(v) => upItem(i.id, "gw", v)} /></Field>}
                {adhesive && <Field label={t("netWeight")}><NumInput value={i.nw ?? ""} suffix="kg" onChange={(v) => upItem(i.id, "nw", v)} /></Field>}
                <Field label={adhesive ? t("priceKg") : t("price")}><NumInput value={i.price} suffix={adhesive ? `${d.currency}/kg` : d.currency} onChange={(v) => upItem(i.id, "price", v)} /></Field>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-sm">
                {adhesive
                  ? <span className="text-slate-500">{t("netWeight")}: <b className="text-slate-800">{plain(num(i.nw))} kg</b></span>
                  : <span className="text-slate-500">{t("sqm")}: <b className="text-slate-800">{plain(itemSqm(i))}</b></span>}
                <span className="text-slate-500">{t("total")}: <b className="text-slate-800">{money(itemTotal(i))} {d.currency}</b></span>
              </div>
            </div>
          ))}
        </section>

        <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
          <Field label={t("notes")}><textarea rows={3} className={base} value={d.notes} onChange={(e) => up("notes", e.target.value)} /></Field>
          <Field label={t("receiver")}><input className={base} value={d.receiver} onChange={(e) => up("receiver", e.target.value)} /></Field>
        </section>
      </div>
      <aside className={`shrink-0 border-t border-slate-100 lg:border-s lg:border-t-0 ${d.scanPath ? "lg:w-[38%]" : "lg:w-56"}`}>
        <ScanPane path={d.scanPath} onChange={(v) => up("scanPath", v)} />
      </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span className="text-slate-500">{t("qty")}: <b className="text-slate-900">{plain(T.qty)}</b></span>
          {adhesive && <span className="text-slate-500">{t("grossWeight")}: <b className="text-slate-900">{plain(T.gw)} kg</b></span>}
          <span className="text-slate-500">{adhesive ? t("netWeight") : isOther(d) ? otherLabel(d) || "—" : t("sqm")}: <b className="text-slate-900">{adhesive ? `${plain(T.nw)} kg` : isOther(d) ? plain(T.other) : plain(T.sqm)}</b></span>
          <span className="text-slate-500">{t("total")}: <b className="text-red-700">{money(T.total, 3)} {d.currency}</b></span>
        </div>
        <div className="flex items-center gap-2">
          {err && <span className="mr-2 text-sm text-red-600">{t("required")}</span>}
          <button onClick={onCancel} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">{t("cancel")}</button>
          <button onClick={submit} disabled={busy} className="flex min-w-[5.5rem] items-center justify-center rounded-lg bg-sky-600 px-5 py-2 text-sm font-medium text-white shadow-sm hover:bg-sky-700 disabled:opacity-70">{busy ? <Spinner size={18} /> : t("save")}</button>
        </div>
      </div>
    </>
  );
}