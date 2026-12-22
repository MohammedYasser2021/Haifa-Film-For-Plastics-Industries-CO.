// Invoice number of a delivery: its own field (kept in the notes meta). Older records: read from the notes ("Invoice 0051").
export const parseInvoice = (notes) => (String(notes || "").match(/invoice\s*(?:no\.?|#)?\s*[:.]?\s*([0-9][A-Za-z0-9-]*(?:\s*\+\s*[A-Za-z0-9-]+)*)/i) || [])[1] || "";
export const invoiceOf = (d) => d?.invoice ?? parseInvoice(d?.notes);
const parts = (v) => String(v || "").split("+").map((x) => x.trim().toUpperCase().replace(/^0+(?=\d)/, "")).filter(Boolean);

// the other deliveries that already carry one of these numbers (allowed, but worth knowing)
export const sameInvoice = (d, list) => { const mine = new Set(parts(invoiceOf(d))); return mine.size ? list.filter((x) => x.id !== d.id && parts(invoiceOf(x)).some((p) => mine.has(p))) : []; };

// numbers skipped in the sequence; a jump of more than 30 is a new numbering, not 30 lost invoices
export function missingInvoices(list) {
  const raw = list.flatMap((d) => parts(invoiceOf(d))).filter((p) => /^\d+$/.test(p));
  const nums = [...new Set(raw.map(Number))].sort((a, b) => a - b), out = [];
  const width = Math.max(4, ...list.map((d) => (String(invoiceOf(d)).match(/^\d+/) || [""])[0].length));
  nums.forEach((n, i) => { if (i && n - nums[i - 1] <= 30) for (let k = nums[i - 1] + 1; k < n; k++) out.push(String(k).padStart(width, "0")); });
  return out;
}
