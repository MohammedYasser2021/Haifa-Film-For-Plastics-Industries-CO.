import React from "react";

// Shared look of every recharts chart.  Colours that must follow light / dark mode use currentColor (the wrapper carries a
// text-slate-* class, which index.css already re-maps in dark mode); series colours are mid-tones that read well on both.
export const COLORS = { sky: "#0ea5e9", amber: "#f59e0b", emerald: "#10b981", rose: "#f43f5e", violet: "#8b5cf6", slate: "#94a3b8", indigo: "#6366f1" };
export const STAGE_COLOR = { blow: COLORS.sky, print: COLORS.amber, coat: COLORS.emerald };
export const AGING_COLOR = { b0: COLORS.emerald, b30: COLORS.amber, b60: "#f97316", b90: COLORS.rose };

export const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export const axisProps = { tick: { fontSize: 11, fill: "currentColor" }, tickLine: false, axisLine: { stroke: "currentColor", strokeOpacity: 0.2 } };
export const gridProps = { stroke: "currentColor", strokeOpacity: 0.12, vertical: false };

// tooltip: uses the same utility classes as the cards, so dark mode applies automatically
export function Tip({ active, payload, label, fmt = (v) => v, labelFmt = (l) => l }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {label !== undefined && label !== "" && <p className="mb-1 font-semibold text-slate-800">{labelFmt(label)}</p>}
      {payload.filter((p) => p.value !== undefined && p.value !== null).map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color || p.fill }} />
          <span>{p.name}</span><b className="ms-auto ps-3 tabular-nums text-slate-900">{fmt(p.value, p)}</b>
        </p>
      ))}
    </div>
  );
}

export function ChartBox({ height = 260, children, className = "" }) {
  return <div className={`w-full text-slate-500 ${className}`} style={{ height, minWidth: 0 }}>{children}</div>;
}
