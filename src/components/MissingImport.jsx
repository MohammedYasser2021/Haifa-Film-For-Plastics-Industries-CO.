import React, { useRef, useState } from "react";
import { Upload, Check, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { saveDelivery } from "../lib/api";
import { readMissingFile, translateRows, planChanges, applyChanges } from "../lib/importMissing";

const TEXT = {
  ar: { up: "رفع الملف بعد ملؤه", none: "مفيش حاجة جديدة تتطبق من الملف ده.", apply: "تطبيق", cancel: "إلغاء", done: "تسليمات اتعدلت", fail: "تعذر الحفظ (اتغيرت في الوقت ده أو مفيش صلاحية)", wrong: "ده مش ملف البيانات الناقصة", conflict: "مختلف عن المحفوظ", partial: "بعض السطور ليها سعر بالفعل", currency: "مفيش عملة في الملف: هتفضل", files: "الملفات مختلفة: اختار واحد", notFound: "الرقم التعريفي مش موجود", unreadable: "تعذرت قراءة القيمة", brandZh: "تعذرت الترجمة: اكتبها بالإنجليزي، أو علّم عليها عشان تفضل", translated: "ترجمة آلية: راجع وعلّم", all: "تحديد الكل", manual: "محتاجين اختيار يدوي (مش داخلين في تحديد الكل)" },
  en: { up: "Upload filled file", none: "Nothing new to apply in this file.", apply: "Apply", cancel: "Cancel", done: "Deliveries updated", fail: "Could not be saved (changed meanwhile or no permission)", wrong: "This is not a Missing info file",
    conflict: "Different from what is saved", partial: "Some rows already have a price", currency: "No currency in the file: stays", files: "The files disagree: pick one", notFound: "ID not found", unreadable: "Could not read the value", brandZh: "Could not translate: type it in English, or tick to keep it", translated: "Machine translation: check and tick",
    all: "Select all", manual: "need a manual choice (not included in Select all)" },
  zh: { up: "上传已填文件", none: "此文件没有需要更新的内容。", apply: "应用", cancel: "取消", done: "发货单已更新", fail: "无法保存（期间已被修改或没有权限）", wrong: "这不是缺少信息文件",
    conflict: "与已保存的不同", partial: "部分行已有单价", currency: "文件中无币种，保持", files: "文件内容不一致，请选择一个", notFound: "找不到 ID", unreadable: "无法读取该值", brandZh: "无法翻译：请输入英文，或勾选保留", translated: "机器翻译：请核对后勾选",
    all: "全选", manual: "需要手动选择（不包含在全选中）" },
};

export default function MissingImport({ list, label, onChanged }) {
  const { t, o, lang } = useI18n();
  const { success, error } = useFeedback();
  const [plan, setPlan] = useState(null);
  const [on, setOn] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const s = TEXT[lang] || TEXT.en;

  const load = async (files) => {
    if (!files.length) return;
    setBusy(true);
    try {
      const rows = (await Promise.all(files.map(readMissingFile))).flat();
      const p = planChanges(list, await translateRows(rows));
      setPlan(p);
      setOn(new Set(p.changes.filter((c) => !c.warn).map((c) => c.key)));   // only safe changes start ticked
    } catch { error(s.wrong); }
    setBusy(false);
  };
  const toggle = (c) => setOn((prev) => {
    const n = new Set(prev);
    if (n.has(c.key)) n.delete(c.key);
    else { plan.changes.filter((x) => x.slot === c.slot).forEach((x) => n.delete(x.key)); n.add(c.key); }
    return n;
  });
  // Select all: ticks every change, including the machine-translated ones, except the ones that cannot be decided in bulk:
  // "files" (two files disagree: one must be picked), "brandZh" (a Chinese brand name that was not translated) and "conflict" (would overwrite a saved value)
  const bulk = (plan?.changes || []).filter((c) => !["files", "brandZh", "conflict"].includes(c.warn));
  const manual = (plan?.changes.length || 0) - bulk.length;
  const allOn = bulk.length > 0 && bulk.every((c) => on.has(c.key));
  const toggleAll = () => setOn((prev) => {
    const n = new Set(prev);
    if (allOn) bulk.forEach((c) => n.delete(c.key));
    else bulk.forEach((c) => n.add(c.key));
    return n;
  });
  // a brand name cannot be translated automatically: it can be typed in English here before applying
  const rename = (c, value) => {
    setPlan((p) => ({ ...p, changes: p.changes.map((x) => (x.key === c.key ? { ...x, value } : x)) }));
    setOn((prev) => { const n = new Set(prev); value.trim() ? n.add(c.key) : n.delete(c.key); return n; });
  };
  const apply = async () => {
    setBusy(true);
    const groups = new Map();
    plan.changes.filter((c) => on.has(c.key)).forEach((c) => groups.set(c.d.id, [...(groups.get(c.d.id) || []), c]));
    let ok = 0; const failed = [];
    for (const [id, changes] of groups) {
      const d = list.find((x) => x.id === id);
      try { if (!d) throw new Error("GONE"); await saveDelivery(applyChanges(d, changes), false); ok++; }
      catch { failed.push(changes[0].id); }
    }
    await onChanged?.();
    setPlan(null); setBusy(false);
    if (ok) success(`${s.done}: ${ok}`);
    if (failed.length) error(`${s.fail}: ${failed.join(", ")}`);
  };
  const show = (field, v) => (field === "thickness" ? `${Number(v) / 10}C` : ["color", "logo", "viscosity"].includes(field) ? o(v) : v);

  return (
    <div className="space-y-3">
      <input ref={input} type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => { load([...e.target.files]); e.target.value = ""; }} />
      <button type="button" disabled={busy} onClick={() => input.current.click()} className="flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"><Upload size={16} />{s.up}</button>
      {plan && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          {!plan.changes.length && <p className="p-4 text-sm text-slate-500">{s.none}</p>}
          {bulk.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-2.5 text-sm">
              <label className="flex cursor-pointer items-center gap-3 font-medium text-slate-700">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-sky-600" checked={allOn} onChange={toggleAll} />
                {s.all} ({bulk.filter((c) => on.has(c.key)).length}/{bulk.length})
              </label>
              {manual > 0 && <span className="text-xs text-amber-700">{manual} {s.manual}</span>}
            </div>
          )}
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {plan.changes.map((c) => (
              <li key={c.key}><label className="flex cursor-pointer gap-3 px-4 py-2.5 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-sky-600" checked={on.has(c.key)} onChange={() => toggle(c)} />
                <span className="min-w-0">
                  <b className="font-mono text-xs text-sky-700">{c.id}</b> <span className="text-slate-500">{label(c.d)} · {c.d.date}</span><br />
                  {t(`miss_${c.field}`)}: {c.old && <span className="text-slate-400 line-through">{c.old}</span>} → {c.field === "brand"
                    ? <input type="text" dir="ltr" value={c.value} onChange={(e) => rename(c, e.target.value)} className="rounded-lg border border-slate-200 px-2 py-0.5 text-sm font-semibold" />
                    : <b dir="ltr">{show(c.field, c.value)} {c.currency || ""}</b>}
                  {c.original && <span className="ms-2 text-xs text-slate-400">({c.original})</span>}
                  {c.warn && <span className="ms-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-800 ring-1 ring-amber-200">{s[c.warn]}{c.warn === "currency" ? ` ${c.currency}` : ""}{c.warn === "files" ? ` (${c.file})` : ""}</span>}
                </span>
              </label></li>
            ))}
          </ul>
          {plan.problems.map((p, i) => <p key={i} className="px-4 py-1 text-xs text-red-600">{p.id}: {s[p.type]} {p.value || ""} ({p.file})</p>)}
          <div className="flex gap-2 border-t border-slate-100 p-3">
            <button type="button" disabled={busy || !on.size} onClick={apply} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"><Check size={16} />{s.apply} ({on.size})</button>
            <button type="button" disabled={busy} onClick={() => setPlan(null)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"><X size={16} />{s.cancel}</button>
          </div>
        </section>
      )}
    </div>
  );
}
