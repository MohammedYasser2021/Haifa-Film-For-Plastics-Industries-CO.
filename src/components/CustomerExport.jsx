import React, { useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useFeedback } from "./Feedback";
import { groupByCustomer, exportCustomers } from "../lib/exportCustomer";

// Download of everything the filters currently show
export default function CustomerExport({ filtered, label }) {
  const { lang } = useI18n();
  const { success, error } = useFeedback();
  const [done, setDone] = useState(null);   // progress while a file is being made
  const zh = lang === "zh", ar = lang === "ar";
  const groups = groupByCustomer(filtered, label);
  const run = async (kind) => {
    let n = 0; setDone(0);
    try { await exportCustomers(kind, groups, lang, () => setDone(++n)); success(zh ? "文件已生成" : ar ? "ملفاتك جاهزة" : "Your files are ready"); }
    catch { error(zh ? "文件生成失败" : ar ? "تعذر إنشاء الملف." : "Could not create the file."); }
    setDone(null);
  };
  const off = done !== null || !filtered.length;
  const btn = "flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";

  return (
    <div className="border-b border-slate-100 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">
          {done !== null ? `${zh ? "生成中" : ar ? "جاري التجهيز" : "Preparing"} ${done}/${filtered.length}…`
            : ar ? `تحميل ${filtered.length} إذن (ملف لكل عميل)` : zh ? `下载 ${filtered.length} 张发货单（每个客户一个文件）` : `Download ${filtered.length} notes (one file per customer)`}
        </span>
        <button type="button" disabled={off} onClick={() => run("excel")} className={`${btn} ms-auto text-emerald-700`}><FileSpreadsheet size={16} />Excel</button>
        <button type="button" disabled={off} onClick={() => run("pdf")} className={`${btn} text-rose-700`}><FileText size={16} />PDF</button>
      </div>
    </div>
  );
}
