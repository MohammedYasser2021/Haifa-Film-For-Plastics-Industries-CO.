import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Check, Search, Plus, X } from "lucide-react";

const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");

// Dropdown that shows ~6 options and scrolls for the rest (+ a search box when the list is long)
// Optional (used by the production forms, everything else behaves as before):
//   creatable + onCreate(text) -> value | falsy   "+ Add “text”" row when the typed text is not in the list; the returned value is selected
//   createLabel(text)          text of that row            searchPlaceholder   hint inside the search box
//   showUnknown                show a stored value that is not in the list (old data) instead of the placeholder
//   clearLabel                 adds a first row that empties the value          compact   the smaller size of the table-like forms
export default function SearchSelect({ value, onChange, options, placeholder, className = "", creatable = false, onCreate, createLabel, searchPlaceholder = "", showUnknown = false, clearLabel, compact = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const selected = options.find((o) => o.value === value);
  const hasValue = selected && selected.value !== "";
  const unknown = !hasValue && showUnknown && value ? String(value) : "";
  const needle = q.trim();
  const list = options.filter((o) => !needle || `${o.label} ${o.sub || ""}`.toLowerCase().includes(needle.toLowerCase()) || (key(needle) && key(`${o.label}${o.sub || ""}`).includes(key(needle))));
  const exact = needle ? options.find((o) => key(o.label) === key(needle) || key(o.value) === key(needle) || (o.keys || []).includes(key(needle))) : null;
  const canCreate = creatable && !!onCreate && !!key(needle) && !exact;

  const pick = (o) => { onChange(o.value); setOpen(false); };
  const create = async () => {
    if (busy || !canCreate) return;
    setBusy(true);
    try { const v = await onCreate(needle); if (v) { onChange(v); setOpen(false); } }
    finally { setBusy(false); }
  };
  const onEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (exact) pick(exact); else if (list.length) pick(list[0]); else create();
  };

  const trigger = compact
    ? "flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-start text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100 disabled:opacity-60"
    : "flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start text-sm outline-none transition focus:border-sky-500 focus:ring-4 focus:ring-sky-100 disabled:opacity-60";

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" disabled={disabled} onClick={() => { setOpen(!open); setQ(""); }} className={trigger}>
        <span className={`truncate ${hasValue || unknown ? "text-slate-900" : "text-slate-500"}`}>{hasValue ? selected.label : unknown || placeholder}</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[15rem] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          {(options.length > 8 || creatable) && (
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search size={15} className="absolute start-2.5 top-2.5 text-slate-400" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onEnter} placeholder={searchPlaceholder} autoComplete="off" style={{ paddingInlineStart: 32 }}
                  className="w-full rounded-lg border border-slate-200 py-2 pe-3 text-sm outline-none focus:border-sky-500" />
              </div>
            </div>
          )}
          <ul className="max-h-60 overflow-y-auto py-1">
            {canCreate && (
              <li>
                <button type="button" disabled={busy} onClick={create} className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-sm font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-60">
                  <Plus size={15} className="shrink-0" /><span className="truncate">{createLabel ? createLabel(needle) : needle}</span>
                </button>
              </li>
            )}
            {clearLabel && value && !needle && (
              <li>
                <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-start text-sm text-slate-500 hover:bg-slate-50">
                  <X size={15} className="shrink-0" />{clearLabel}
                </button>
              </li>
            )}
            {list.map((o) => (
              <li key={o.value}>
                <button type="button" onClick={() => pick(o)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-start text-sm hover:bg-sky-50 ${o.value === value ? "bg-sky-50 font-medium text-sky-700" : "text-slate-700"}`}>
                  <span className="truncate">{o.label}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400">{o.sub}{o.value === value && <Check size={15} className="text-sky-600" />}</span>
                </button>
              </li>
            ))}
            {list.length === 0 && !canCreate && <li className="px-3 py-3 text-center text-sm text-slate-400">—</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
