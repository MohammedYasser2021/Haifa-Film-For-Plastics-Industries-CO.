// Chinese -> English for free text, through the public MyMemory service (no key; a few thousand characters a day).
// Returns null when it cannot translate (offline, daily limit): the caller then keeps the original text.
const cache = new Map();
export const hasChinese = (v) => /[\u3400-\u9fff]/.test(String(v ?? ""));
export async function toEnglish(text) {
  if (cache.has(text)) return cache.get(text);
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=zh-CN|en`, { signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    const out = String(data?.responseData?.translatedText || "").trim();
    if (Number(data?.responseStatus) !== 200 || !out || /MYMEMORY WARNING/i.test(out) || hasChinese(out)) return null;
    cache.set(text, out);
    return out;
  } catch { return null; }
}
