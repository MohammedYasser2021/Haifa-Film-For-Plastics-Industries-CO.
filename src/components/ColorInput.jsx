import { useRef, useState } from "react";
import { useI18n } from "../lib/i18n";
import { COLORS, normColor } from "../lib/utils";

const OTHER = "__other";

// Colour: the normal dropdown of the usual colours. "Other colour" opens a box to type any colour that is not in the list.
export default function ColorInput({ value, onChange, render = (x) => x, className = "", placeholder = "", label }) {
  const { lang } = useI18n();
  const [typing, setTyping] = useState(false);
  const before = useRef("");   // put back if "Other" is chosen and nothing is typed
  const v = value || "";
  const custom = typing || (v !== "" && !COLORS.includes(v));
  const pick = (x) => {
    if (x !== OTHER) { setTyping(false); onChange(x); return; }
    before.current = v;
    setTyping(true);
    onChange("");
  };
  const done = (e) => {
    const c = normColor(e.target.value) || before.current;
    setTyping(false);
    if (c !== v) onChange(c);
  };
  return (
    <div className="space-y-1">
      <select className={className} value={custom ? OTHER : v} aria-label={label} onChange={(e) => pick(e.target.value)}>
        {!custom && v === "" && <option value="" disabled>{placeholder || "—"}</option>}
        {COLORS.map((c) => <option key={c} value={c}>{render(c)}</option>)}
        <option value={OTHER}>{lang === "zh" ? "其他颜色…" : lang === "ar" ? "لون تاني…" : "Other colour…"}</option>
      </select>
      {custom && <input className={className} value={v} autoFocus={typing} aria-label={label}
        placeholder={lang === "zh" ? "输入颜色" : lang === "ar" ? "اكتب اللون" : "Type the colour"} onChange={(e) => onChange(e.target.value)} onBlur={done} />}
    </div>
  );
}
