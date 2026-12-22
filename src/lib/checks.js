import { num } from "./utils";

const AR = "٠١٢٣٤٥٦٧٨٩";
const digits = (s) => String(s || "").replace(/[٠-٩]/g, (c) => AR.indexOf(c));

// Adhesive Film: the weights of the rolls pasted / typed as numbers, gross then net, roll after roll:  "70 66 69 65 71.5 67.5" (one line or many lines, spaces / commas / tabs)
// -> { rolls: [{ gw, nw }], odd: <count when it is odd>, swapped: <rolls whose net is higher than the gross> }
export function parseWeights(text) {
  const nums = (digits(text).match(/\d+(?:\.\d+)?/g) || []).map(parseFloat);   // only "." is a decimal point: a comma separates the numbers (70,66 = 70 and 66)
  if (nums.length % 2) return { rolls: [], odd: nums.length, swapped: 0 };
  const rolls = [];
  for (let k = 0; k < nums.length; k += 2) rolls.push({ gw: nums[k], nw: nums[k + 1] });
  return { rolls, odd: 0, swapped: rolls.filter((r) => r.nw > r.gw).length };
}

// quick line entry:  "1295x1000 14"  ->  width 1.295 m, 1000 m/roll, 14 rolls
export function parseQuickLines(text) {
  const items = [], bad = [];
  digits(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const m = line.match(/^(\d+(?:[.,]\d+)?)\s*[x*×X]\s*(\d+(?:[.,]\d+)?)\s*(?:[x*×X,;:=\s-]+)\s*(\d+(?:[.,]\d+)?)\s*(?:rolls?|لفة|لفات|卷)?$/i);
    if (!m) return bad.push(line);
    const [w, l, q] = [m[1], m[2], m[3]].map((x) => parseFloat(x.replace(",", ".")));
    items.push({ width: String(w >= 10 ? +(w / 1000).toFixed(4) : w), length: String(l), qty: String(q) });
  });
  return { items, bad };
}
