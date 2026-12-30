// The product catalogue (Marketing page): three ready PDFs (designed once), the company contacts are on the last page.
import ar from "../assets/marketing/catalog-ar.pdf?url";
import en from "../assets/marketing/catalog-en.pdf?url";
import zh from "../assets/marketing/catalog-zh.pdf?url";

export const CATALOGS = {
  ar: { url: ar, label: "Arabic", file: "Haifa-Film-Catalogue-Arabic.pdf" },
  en: { url: en, label: "English", file: "Haifa-Film-Catalogue-English.pdf" },
  zh: { url: zh, label: "中文", file: "Haifa-Film-Catalogue-Chinese.pdf" },
};

// digits for wa.me: "+20 10..." / "0020 10..." / Egyptian "010..." -> "2010..."
export const waNumber = (p) => {
  let d = String(p || "").replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/\D/g, "").replace(/^00/, "");
  if (/^01\d{9}$/.test(d)) d = `2${d}`;
  return d.length >= 8 ? d : "";
};

export async function buildCatalog(l) {
  const c = CATALOGS[l];
  const res = await fetch(c.url);
  if (!res.ok) throw new Error("catalog");
  return new File([await res.arrayBuffer()], c.file, { type: "application/pdf" });
}
