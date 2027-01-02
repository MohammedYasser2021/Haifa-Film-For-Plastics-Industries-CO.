import { MAX_MB } from "./filesApi";
import { fetchAbbreviations } from "./abbreviationsApi";
import { fetchCustomers } from "./api";

// the "deliveries" words of the Abbreviations page: { Chinese: English }. If they cannot be loaded, the built-in ones are used.
const loadWords = async () => {
  try { return Object.fromEntries((await fetchAbbreviations()).rows.filter((r) => r.section === "deliveries").map((r) => [r.zh, r.en])); }
  catch { return {}; }
};

// The PDF to upload: with the English strips when that works, otherwise the original (note says why).
export async function withTranslation(file, onProgress, lang = "en") {
  const say = (en, zh, ar) => (lang === "zh" ? zh : lang === "ar" ? ar : en);
  if (!/\.pdf$/i.test(file.name)) return { file };
  try {
    const { translatePdf } = await import("./pdfTranslate");      // loaded only when a PDF is picked
    const out = await translatePdf(file, onProgress, await loadWords(), await fetchCustomers().catch(() => []));
    if (out.size > MAX_MB * 1024 * 1024) return { file, note: say("The translated file is too large: the original was uploaded", "翻译后的文件过大：已上传原文件", "الملف المترجم كبير قوي: اترفع الملف الأصلي") };
    return { file: out };
  } catch (e) {
    console.error(e);
    return { file, note: say("Translation failed: the original was uploaded", "翻译失败：已上传原文件", "الترجمة فشلت: اترفع الملف الأصلي") };
  }
}
