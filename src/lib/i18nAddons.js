// Texts of the Abbreviations page and of the Adhesive Film delivery type (kept apart from the older dictionaries).
export const addons = {
  en: {
    navMarketing: "Marketing", marketingSub: "Product catalogue to send to new customers",
    // ---- Adhesive Film (Deliveries) ----
    deliveryType: "Delivery type", typeRegular: "Regular (priced per m²)", typeAdhesive: "Adhesive Film (priced per net kg)",
    typeAdhesiveHint: "Adhesive Film is priced on the NET WEIGHT (kg) x the unit price per kg, not on the area. Enter the gross and net weight of every row.",
    typeLocked: "The type of a saved delivery cannot be changed - duplicate it to make the other type.",
    grossWeight: "Gross Weight (kg)", netWeight: "Net Weight (kg)", priceKg: "Unit Price / kg",
    // ---- Abbreviations page ----
    navAbbreviations: "Abbreviations", abbreviationsSub: "Chinese terms and what to write instead, so scanned notes are read correctly.",
    ab_deliveries: "Deliveries", ab_blowing: "Blowing", ab_printing: "Printing", ab_coating: "Coating",
    ab_all: "All sections", ab_search: "Search Chinese, English or notes…", ab_add: "Add abbreviation", ab_edit: "Edit abbreviation",
    ab_chinese: "Chinese", ab_english: "Write on paper (English / abbreviation)", ab_note: "Notes", ab_section: "Section", ab_actions: "Actions",
    ab_count: "{0} abbreviations", ab_none: "No abbreviations found.", ab_saved: "Abbreviation saved", ab_deleted: "Abbreviation deleted",
    ab_deleteTitle: "Delete abbreviation", ab_exists: "This Chinese term already exists in this section.", ab_required: "Chinese and English are required.",
    ab_print: "Print", ab_pdf: "PDF", ab_excel: "Excel", ab_export: "Export / print", ab_scope: "What to export", ab_thisSection: "Current section",
    ab_localOnly: "The abbreviations table is not created in the database yet, so changes are kept on this device only. Run supabase-abbreviations.sql once in Supabase (SQL Editor), then refresh.",
    ab_title: "Abbreviations", ab_generated: "Generated", ab_noteHint: "Optional: where it appears or how to use it",
    ab_chinesePh: "e.g. 黑白膜", ab_englishPh: "e.g. B&W",
  },
  zh: {
    navMarketing: "市场推广", marketingSub: "发给新客户的产品目录",
    deliveryType: "发货类型", typeRegular: "普通（按平方米计价）", typeAdhesive: "高分子膜 Adhesive Film（按净重计价）",
    typeAdhesiveHint: "Adhesive Film 按净重(kg) x 每公斤单价计价，而不是按面积。请填写每行的毛重和净重。",
    typeLocked: "已保存发货单的类型不能更改，请复制后创建另一种类型。",
    grossWeight: "毛重 (kg)", netWeight: "净重 (kg)", priceKg: "单价 / kg",
    navAbbreviations: "缩写对照", abbreviationsSub: "中文术语及对应的英文/缩写写法，让扫描单据更容易被正确识别。",
    ab_deliveries: "发货", ab_blowing: "吹塑", ab_printing: "印刷", ab_coating: "涂布",
    ab_all: "全部部门", ab_search: "搜索中文、英文或备注…", ab_add: "添加缩写", ab_edit: "编辑缩写",
    ab_chinese: "中文", ab_english: "单据上书写（英文/缩写）", ab_note: "备注", ab_section: "部门", ab_actions: "操作",
    ab_count: "{0} 条缩写", ab_none: "没有找到缩写。", ab_saved: "缩写已保存", ab_deleted: "缩写已删除",
    ab_deleteTitle: "删除缩写", ab_exists: "该部门已存在此中文术语。", ab_required: "中文和英文为必填项。",
    ab_print: "打印", ab_pdf: "PDF", ab_excel: "Excel", ab_export: "导出 / 打印", ab_scope: "导出范围", ab_thisSection: "当前部门",
    ab_localOnly: "数据库中尚未创建缩写表，修改仅保存在本设备。请在 Supabase（SQL Editor）运行一次 supabase-abbreviations.sql，然后刷新。",
    ab_title: "缩写对照", ab_generated: "生成日期", ab_noteHint: "可选：出现位置或使用方法",
    ab_chinesePh: "例如 黑白膜", ab_englishPh: "例如 B&W",
  },
};
