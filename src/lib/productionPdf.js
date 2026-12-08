import { jsPDF } from "jspdf";
import logo from "../assets/logo.png";
import fontUrl from "../assets/fonts/NotoSansSC-Regular-subset.ttf";
import { COMPANY_SHORT, COMPANY_SUB } from "./utils";
import { makeTranslator } from "./exportTranslate";
import { STAGES, STAGE_KEYS, hasVal, num, fmtN, summarize } from "./production";
import { pickEntries, exportFileName } from "./productionExcel";

// ---------------------------------------------------------------------------------------------
//  Production PDF  -  A4 landscape, one clean business report per selected stage (+ optional daily summary).
//  Real (vector) text drawn with jsPDF - nothing is an image except the small logo - so the file is searchable,
//  prints sharp and stays small.  Same layout for blown film / printing / coating; only the columns differ.
//  English-only reports use the built-in Helvetica; Chinese (or bilingual) reports load a Chinese font the first time.
// ---------------------------------------------------------------------------------------------

const PW = 841.89, PH = 595.28;     // A4 landscape, pt
const MX = 30, MT = 32, MB = 40;    // margins
const INK = [30, 41, 59], MUTED = [100, 116, 139], ACCENT = [30, 58, 95], RULE = [203, 213, 225], SOFT = [241, 245, 249], FAINT = [226, 232, 240], GRID = [148, 163, 184];   // GRID = table borders

const T = {
  period: ["期间", "Period"], allDates: ["全部日期", "All dates"], generated: ["生成日期", "Generated"],
  days: ["天数", "Days"], rows: ["行数", "Rows"], total: ["合计", "Total"],
  prepared: ["制表人", "Prepared by"], confirmed: ["确认人（签字）", "Confirmed by (signature)"], date: ["日期", "Date"],
  summary: ["每日汇总", "Daily summary"], rolls: ["卷数", "Rolls"], outMeters: ["产出米数", "Output meters"], matKg: ["领料合计(KG)", "Materials (kg)"],
  rawMeters: ["领用米数", "Raw meters used"], tubes: ["管子/卷数", "Tubes"], report: ["投产报告", "Production Report"],
};
const TITLE = { blow: ["吹膜投产表", "Blown Film Production Sheet"], print: ["印刷投产表", "Printing Production Sheet"], coat: ["涂布投产表", "Coating Production Sheet"] };
const WD = { zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const KL = { p_days: "days", p_rolls: "rolls", p_outMeters: "outMeters", p_matKg: "matKg", p_rawMeters: "rawMeters", p_tubes: "tubes" };

// text in the language(s) of the report: [zh, en] -> "zh" | "en" | "zh / en"
const tx = (key, hl) => (hl === "en" ? T[key][1] : hl === "both" ? `${T[key][0]} / ${T[key][1]}` : T[key][0]);
const two = (zh, en, hl) => (hl === "en" ? en : hl === "both" ? `${zh}\n${en}` : zh);   // two-line heading for bilingual reports
const wk = (iso, hl) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return hl === "en" ? WD.en[d] : hl === "both" ? `${WD.zh[d]} ${WD.en[d]}` : WD.zh[d]; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const CJK_RE = /[⺀-鿿＀-￯　-〿]/;

// ---------- font / logo loading ----------
let fontB64 = null;
async function loadFont() {
  if (fontB64) return fontB64;
  const buf = new Uint8Array(await (await fetch(fontUrl)).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return (fontB64 = btoa(bin));
}
async function loadLogo() {
  try {
    const img = new Image();
    img.src = logo;
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d").drawImage(img, 0, 0);
    return { data: c.toDataURL("image/png"), ratio: img.naturalWidth / img.naturalHeight };
  } catch { return null; }   // no logo -> the company name alone
}

// ---------- text helpers (they need the pdf for measuring) ----------
function makeText(pdf, face) {
  const font = (bold) => pdf.setFont(face === "cjk" ? "NotoSC" : "helvetica", face === "cjk" ? "normal" : bold ? "bold" : "normal");
  const w = (s) => pdf.getTextWidth(s);
  // lines of `text` that fit into `width`: breaks at spaces and between Chinese characters; a word longer than the column is cut
  const wrap = (text, width) => {
    const out = [];
    String(text ?? "").split("\n").forEach((part) => {
      const toks = part.match(/[⺀-鿿＀-￯　-〿]|[^\s⺀-鿿＀-￯　-〿]+|\s+/g) || [""];
      let cur = "";
      const push = () => { out.push(cur.replace(/\s+$/, "")); cur = ""; };
      const merged = [];
      toks.forEach((t) => { if (merged.length && /^[（(《【“‘]$/.test(merged[merged.length - 1]) && !/^\s+$/.test(t)) merged[merged.length - 1] += t; else merged.push(t); });   // an opening bracket stays with what follows
      merged.forEach((t) => {
        if (/^\s+$/.test(t)) { if (cur) cur += " "; return; }
        if (cur && /^[）)，。、：；！？》】”’,.;:]+$/.test(t)) { cur += t; return; }   // closing brackets / punctuation never start a line
        if (w(cur + t) <= width + 0.05) { cur += t; return; }
        if (cur) push();
        if (w(t) <= width + 0.05) { cur = t; return; }
        [...t].forEach((ch) => { if (w(cur + ch) > width && cur) push(); cur += ch; });   // very long word
      });
      push();
    });
    return out.length ? out : [""];
  };
  // narrowest width a text can be squeezed to: its longest word, or about 5 Chinese characters (one character per line is unreadable)
  const longestToken = (text, nCjk = 5) => Math.max(0, ...String(text ?? "").split("\n").flatMap((l) => (l.match(new RegExp(`[\\u2e80-\\u9fff\\uff00-\\uffef\\u3000-\\u303f]{1,${nCjk}}|[^\\s\\u2e80-\\u9fff\\uff00-\\uffef\\u3000-\\u303f]+`,"g")) || []).map(w)));
  const longestLine = (text) => Math.max(0, ...String(text ?? "").split("\n").map(w));
  return { font, w, wrap, longestToken, longestLine };
}

// ---------- the report model (what is printed) - same data / rules as the Excel sheet ----------
function stageModel(st, list, { hl, repeatDate, tr }) {
  const hasWeight = list.some((e) => e.lines.some((ln) => hasVal(ln.weight)));
  const idx = [];
  st.layout.forEach((it, i) => {
    if (it.t === "blank") return;
    if (it.t === "signer" && !list.some((e) => e.signer)) return;   // an empty signer column is not printed (printed as soon as somebody signed)
    if (st.key === "blow" && it.k === "weight" && !hasWeight) return;
    idx.push(i);
  });
  const lineKind = (it) => (it.k === "waste" || it.k === "note" ? "note" : st.lines.find((f) => f.k === it.k)?.kind);
  const isNumLine = (it) => it.t === "line" && lineKind(it) === "num";
  const isNumMat = (it) => it.t === "mat" && !st.mats.find((m) => m.k === it.k)?.text;
  const head = (it) => two(it.zh, it.en, hl);
  const grpOf = (i) => st.groups.find((g) => i >= g.from && i <= g.to);

  const cols = idx.map((i) => {
    const it = st.layout[i];
    const isNum = isNumLine(it) || isNumMat(it);
    return { it, label: head(it), group: grpOf(i) || null, align: isNum ? "right" : "left", num: isNum, isDate: it.t === "date" };
  });
  // heading groups (a group = a run of columns under one common heading)
  const groups = [];
  cols.forEach((c, ci) => {
    const last = groups[groups.length - 1];
    if (c.group && last && last.g === c.group) last.to = ci;
    else groups.push({ g: c.group, from: ci, to: ci, label: c.group ? two(c.group.zh, c.group.en, hl) : "" });
  });

  const blocks = list.map((e) => {
    const matRows = st.key === "coat" && Array.isArray(e.mats?._rows) && e.mats._rows.length ? e.mats._rows : null;   // glue / mesh values sit on the row they were recorded on
    const n = Math.max(e.lines.length, matRows ? Math.max(...matRows.map((x) => x.i)) + 1 : 0, 1);
    const dateTxt = `${e.date}\n${wk(e.date, hl)}`;
    const rows = Array.from({ length: n }, () => cols.map(() => ""));
    const span = {};   // column index -> text shown once, centred over the rows of the day
    cols.forEach((c, ci) => {
      const it = c.it;
      if (it.t === "date") { if (repeatDate) rows.forEach((r) => { r[ci] = dateTxt; }); else span[ci] = dateTxt; }
      else if (it.t === "mat") {
        const fmt = (v) => (hasVal(v) ? (isNumMat(it) ? fmtN(num(v)) : String(v)) : "");
        if (matRows) rows.forEach((r, j) => { r[ci] = fmt(matRows.find((x) => x.i === j)?.[it.k]); });
        else span[ci] = fmt(e.mats[it.k]);
      } else if (it.t === "signer") span[ci] = e.signer || "";
      else if (it.t === "line") rows.forEach((r, j) => {
        const raw = (e.lines[j] || {})[it.k];
        r[ci] = hasVal(raw) ? (c.num && typeof raw === "number" ? fmtN(raw) : String(tr(lineKind(it), raw))) : "";
      });
    });
    return { rows, span };
  });

  const s = summarize(st.key, list);
  const totals = cols.map((c, ci) => {
    if (ci === 0) return tx("total", hl);
    if (isNumMat(c.it)) return s.mats[c.it.k] ? fmtN(s.mats[c.it.k]) : "";
    if (isNumLine(c.it)) return s.nums[c.it.k] ? fmtN(s.nums[c.it.k]) : "";
    return "";
  });
  const stats = st.stats.map(([lab, get]) => [tx(KL[lab], hl), fmtN(get(s))]);
  return { cols, groups, blocks, totals, stats };
}

function summaryModel(picked, order, hl) {
  const days = [...new Set(picked.map((e) => e.date))].sort();
  const cols = [{ label: tx("date", hl), group: null, align: "left", num: false, isDate: true }];
  const groups = [{ g: null, from: 0, to: 0, label: "" }];
  const items = [];
  order.forEach((k) => {
    const from = cols.length;
    STAGES[k].sumCols.forEach(([lab, get]) => { cols.push({ label: tx(KL[lab], hl), group: k, align: "right", num: true }); items.push({ k, get }); });
    groups.push({ g: k, from, to: cols.length - 1, label: two(TITLE[k][0].replace("表", ""), STAGES[k].en, hl) });
  });
  const val = (it, d) => { const es = picked.filter((e) => e.stage === it.k && e.date === d); return es.length ? it.get(summarize(it.k, es)) : 0; };
  const blocks = days.map((d) => ({ rows: [[`${d}\n${wk(d, hl)}`, ...items.map((it) => (val(it, d) ? fmtN(val(it, d)) : ""))]], span: {} }));
  const totals = [tx("total", hl), ...items.map((it) => fmtN(days.reduce((s, d) => s + val(it, d), 0)))];
  return { cols, groups, blocks, totals, stats: [] };
}

// ---------- drawing ----------
const colour = (pdf, kind, c) => (kind === "text" ? pdf.setTextColor(...c) : kind === "fill" ? pdf.setFillColor(...c) : pdf.setDrawColor(...c));

// Draws one report (title block + table over as many pages as needed). Returns nothing; pages are counted by the caller.
function drawReport(pdf, tt, ctx, { title, meta, model, signatures }) {
  const { hl, logoImg } = ctx;
  const AV = PW - MX * 2;
  const { cols, groups, blocks, totals, stats } = model;
  let page = 0, y = 0;

  // ---- column widths: as narrow as the content allows, the leftover space shared out by need; the font shrinks only if it cannot fit otherwise ----
  let fs = 8.5, widths = [];
  const PAD = 5;
  for (; fs >= 6.5; fs -= 0.5) {
    tt.font(true); pdf.setFontSize(fs);
    const min = [], hmin = [], pref = [];
    cols.forEach((c, ci) => {
      tt.font(true);
      let hm = tt.longestToken(c.label, 2), mn = tt.longestToken(c.label), pf = Math.max(mn, Math.min(tt.longestLine(c.label), 64));   // a heading may wrap onto 2-3 lines, so it does not claim the width of its full text
      tt.font(false);
      const cells = [totals[ci]];
      blocks.forEach((b) => { b.rows.forEach((r) => cells.push(r[ci])); if (b.span[ci] != null) cells.push(b.span[ci]); });
      cells.forEach((t) => { if (!t) return; hm = Math.max(hm, Math.min(tt.longestToken(t, 2), 70)); mn = Math.max(mn, Math.min(tt.longestToken(t), 70)); pf = Math.max(pf, Math.min(tt.longestLine(t), 130)); });
      hmin.push(hm + PAD * 2); min.push(mn + PAD * 2); pref.push(Math.max(mn, pf) + PAD * 2);
    });
    const sMin = min.reduce((a, b) => a + b, 0), sPref = pref.reduce((a, b) => a + b, 0);
    const roomy = sPref <= AV || (AV - sMin) / (sPref - sMin) >= 0.6;   // the largest font that leaves the columns comfortable
    if ((sMin > AV || !roomy) && fs > 6.5) continue;
    if (sMin > AV) { const sH = hmin.reduce((a, b) => a + b, 0), k2 = Math.max(0, Math.min(1, (AV - sH) / Math.max(1, sMin - sH))); widths = hmin.map((h, i) => h + (min[i] - h) * k2); }   // too many columns even at the smallest font: squeeze towards the hard minimum (longest word / 2 Chinese characters)
    else if (sPref <= AV) { const extra = (AV - sPref) / sPref; widths = pref.map((p) => p + p * extra); }
    else { const k = Math.max(0, Math.min(1, (AV - sMin) / (sPref - sMin))); widths = min.map((m, i) => m + (pref[i] - m) * k); }
    const scale = AV / widths.reduce((a, b) => a + b, 0);   // (only matters in the last, smallest-font round)
    widths = widths.map((x) => x * scale);
    break;
  }
  const xs = widths.reduce((acc, w, i) => (acc.push(i ? acc[i - 1] + widths[i - 1] : MX), acc), []);
  const LH = fs * 1.32, PADY = 3.2;

  // ---- page furniture ----
  const startPage = () => {
    if (page++ || ctx.pages > 0) pdf.addPage("a4", "landscape");
    ctx.pages++;
    y = MT;
    if (page === 1) {
      // company line + date, then the title block
      let x = MX;
      if (logoImg) { const h = 24; pdf.addImage(logoImg.data, "PNG", x, y - 4, h * logoImg.ratio, h); x += h * logoImg.ratio + 8; }
      tt.font(true); pdf.setFontSize(10.5); colour(pdf, "text", INK); pdf.text(COMPANY_SHORT, x, y + 2, { baseline: "top" });
      tt.font(false); pdf.setFontSize(7.5); colour(pdf, "text", MUTED); pdf.text(COMPANY_SUB, x, y + 15, { baseline: "top" });
      pdf.setFontSize(8); pdf.text(`${tx("generated", hl)}: ${today()}`, PW - MX, y + 2, { align: "right", baseline: "top" });
      y += 38;
      tt.font(true); pdf.setFontSize(19); colour(pdf, "text", ACCENT); pdf.text(title, MX, y, { baseline: "top" });
      y += 27;
      tt.font(false); pdf.setFontSize(9); colour(pdf, "text", MUTED);
      let mx = MX;
      meta.forEach(([lab, val], i) => {
        const a = `${lab}: `;
        tt.font(false); colour(pdf, "text", MUTED); pdf.text(a, mx, y, { baseline: "top" }); mx += tt.w(a);
        tt.font(true); colour(pdf, "text", INK); pdf.text(val, mx, y, { baseline: "top" }); mx += tt.w(val) + (i < meta.length - 1 ? 22 : 0);
        tt.font(false);
      });
      y += 17;
      if (stats.length) {
        // key figures: small caption above a large value, separated by thin rules
        const bw = Math.min(150, AV / stats.length);
        stats.forEach(([lab, val], i) => {
          const x = MX + i * bw;
          if (i) { colour(pdf, "draw", RULE); pdf.setLineWidth(0.6); pdf.line(x - 10, y + 1, x - 10, y + 30); }
          tt.font(false); pdf.setFontSize(7.5); colour(pdf, "text", MUTED); pdf.text(lab, x, y, { baseline: "top" });
          tt.font(true); pdf.setFontSize(15); colour(pdf, "text", INK); pdf.text(val, x, y + 11, { baseline: "top" });
        });
        y += 40;
      }
      colour(pdf, "draw", ACCENT); pdf.setLineWidth(1.2); pdf.line(MX, y, MX + AV, y);
      y += 8;
    } else {
      tt.font(true); pdf.setFontSize(9); colour(pdf, "text", ACCENT); pdf.text(title, MX, y, { baseline: "top" });
      tt.font(false); pdf.setFontSize(8); colour(pdf, "text", MUTED); pdf.text(`${COMPANY_SHORT}`, PW - MX, y + 1, { align: "right", baseline: "top" });
      y += 16;
      colour(pdf, "draw", ACCENT); pdf.setLineWidth(0.8); pdf.line(MX, y, MX + AV, y);
      y += 6;
    }
    drawHead();
  };

  // ---- table heading: group row + column row; cells outside a group span both rows ----
  const drawHead = () => {
    tt.font(true); pdf.setFontSize(fs);
    const hasGroups = groups.some((g) => g.g);
    const gl = (g) => tt.wrap(g.label, xs[g.to] + widths[g.to] - xs[g.from] - PAD * 2);
    const h1 = hasGroups ? Math.max(...groups.filter((g) => g.g).map((g) => gl(g).length)) * LH + PADY * 2 : 0;
    const cl = cols.map((c, ci) => tt.wrap(c.label, widths[ci] - PAD * 2));
    const h2 = Math.max(...cols.map((c, ci) => (c.group || !hasGroups ? cl[ci].length * LH + PADY * 2 : 0)), LH + PADY * 2);
    const hTot = h1 + h2;
    colour(pdf, "fill", SOFT); pdf.rect(MX, y, AV, hTot, "F");
    colour(pdf, "text", ACCENT);
    groups.forEach((g) => {
      if (!g.g) return;
      const gx = xs[g.from], gw = xs[g.to] + widths[g.to] - gx;
      gl(g).forEach((ln, li) => pdf.text(ln, gx + gw / 2, y + PADY + li * LH, { align: "center", baseline: "top" }));
      colour(pdf, "draw", RULE); pdf.setLineWidth(0.6); pdf.line(gx + 2, y + h1, gx + gw - 2, y + h1);
      colour(pdf, "text", ACCENT);
    });
    cols.forEach((c, ci) => {
      const lines = cl[ci];
      const inGroup = c.group && hasGroups;
      const top = inGroup ? y + h1 : y, h = inGroup ? h2 : hTot;
      const ty = top + (h - lines.length * LH) / 2 + (LH - fs) / 2 - 0.5;
      lines.forEach((ln, li) => {
        if (c.align === "right") pdf.text(ln, xs[ci] + widths[ci] - PAD, ty + li * LH, { align: "right", baseline: "top" });
        else pdf.text(ln, xs[ci] + PAD, ty + li * LH, { baseline: "top" });
      });
    });
    colour(pdf, "draw", GRID); pdf.setLineWidth(0.6);
    for (let ci = 0; ci <= cols.length; ci++) {
      const x = ci < cols.length ? xs[ci] : MX + AV;
      const inside = hasGroups && ci > 0 && ci < cols.length && cols[ci].group && cols[ci - 1].group && cols[ci].group === cols[ci - 1].group;   // inside a group only the lower heading row is divided
      pdf.line(x, inside ? y + h1 : y, x, y + hTot);
    }
    pdf.setLineWidth(0.6); pdf.line(MX, y, MX + AV, y);
    colour(pdf, "draw", ACCENT); pdf.setLineWidth(1); pdf.line(MX, y + hTot, MX + AV, y + hTot);
    y += hTot;
  };

  const LIM = () => PH - MB;
  const cellLines = (t, ci) => (t ? tt.wrap(t, widths[ci] - PAD * 2) : []);
  const drawCell = (txt, ci, top, h, { vcenter = true, bold = false } = {}) => {
    const c = cols[ci];
    const lines = cellLines(txt, ci);
    if (!lines.length) return;
    const ty = (vcenter ? top + (h - lines.length * LH) / 2 : top + PADY) + (LH - fs) / 2 - 0.5;
    lines.forEach((ln, li) => {
      const isWk = c.isDate && li > 0;   // weekday under the date: smaller and grey
      tt.font(bold || (c.isDate && !isWk)); pdf.setFontSize(isWk ? fs - 1 : fs); colour(pdf, "text", isWk ? MUTED : INK);
      if (c.align === "right") pdf.text(ln, xs[ci] + widths[ci] - PAD, ty + li * LH, { align: "right", baseline: "top" });
      else pdf.text(ln, xs[ci] + PAD, ty + li * LH, { baseline: "top" });
    });
    pdf.setFontSize(fs);
  };

  // one day = one block of rows; it is kept together on a page when it fits on one
  const measure = (b) => {
    tt.font(false); pdf.setFontSize(fs);
    const hs = b.rows.map((r) => Math.max(LH + PADY * 2, ...r.map((t, ci) => cellLines(t, ci).length * LH + PADY * 2)));
    Object.entries(b.span).forEach(([ci, t]) => {
      const need = cellLines(t, +ci).length * LH + PADY * 2;
      const have = hs.reduce((a, b2) => a + b2, 0);
      if (need > have) hs[hs.length - 1] += need - have;
    });
    return hs;
  };
  // vertical borders between all columns (and the outer left / right edge)
  const vlines = (y1, y2) => {
    colour(pdf, "draw", GRID); pdf.setLineWidth(0.6);
    for (let ci = 0; ci <= cols.length; ci++) { const x = ci < cols.length ? xs[ci] : MX + AV; pdf.line(x, y1, x, y2); }
  };
  const drawRows = (b, hs, from, to) => {
    const top = y;
    let yy = y;
    for (let j = from; j < to; j++) {
      b.rows[j].forEach((t, ci) => { if (t) drawCell(t, ci, yy, hs[j]); });
      yy += hs[j];
      if (j < to - 1) {   // thin line between the rows of one day (not through the cells that span the whole day)
        colour(pdf, "draw", RULE); pdf.setLineWidth(0.5);
        cols.forEach((_, ci) => { if (b.span[ci] == null) pdf.line(xs[ci], yy, xs[ci] + widths[ci], yy); });
      }
    }
    vlines(top, yy);
    if (from === 0) Object.entries(b.span).forEach(([ci, t]) => drawCell(t, +ci, top, hs.slice(from, to).reduce((a, b2) => a + b2, 0)));
    colour(pdf, "draw", GRID); pdf.setLineWidth(0.7); pdf.line(MX, yy, MX + AV, yy);   // end of the day
    y = yy;
  };

  startPage();
  const TH = LH + PADY * 2 + 2;   // height of the totals row
  blocks.forEach((b, bi) => {
    const hs = measure(b);
    const total = hs.reduce((a, c) => a + c, 0);
    const keep = bi === blocks.length - 1 ? TH : 0;   // the last day always has room for the totals row below it (never a totals row alone on a page)
    if (y + total + keep <= LIM()) { drawRows(b, hs, 0, hs.length); return; }
    if (total <= LIM() - MT - 40) { startPage(); drawRows(b, hs, 0, hs.length); return; }   // fits on a fresh page -> never split a day
    // a very long day: split between its rows
    let j = 0;
    while (j < hs.length) {
      let k = j, acc = 0;
      while (k < hs.length && y + acc + hs[k] <= LIM()) { acc += hs[k]; k++; }
      if (k === j) { startPage(); continue; }
      drawRows(b, hs, j, k);
      j = k;
      if (j < hs.length) startPage();
    }
  });

  // ---- totals row ----
  tt.font(true); pdf.setFontSize(fs);
  const th = TH;
  if (y + th > LIM()) startPage();
  colour(pdf, "fill", SOFT); pdf.rect(MX, y, AV, th, "F");
  colour(pdf, "draw", ACCENT); pdf.setLineWidth(1); pdf.line(MX, y, MX + AV, y); pdf.line(MX, y + th, MX + AV, y + th);
  totals.forEach((t, ci) => {
    if (!t) return;
    tt.font(true); pdf.setFontSize(fs); colour(pdf, "text", ACCENT);
    const ty = y + (th - fs) / 2 - 0.5;
    if (cols[ci].align === "right") pdf.text(t, xs[ci] + widths[ci] - PAD, ty, { align: "right", baseline: "top" });
    else pdf.text(t, xs[ci] + PAD, ty, { baseline: "top" });
  });
  vlines(y, y + th);
  y += th;

  // ---- signature lines (stage reports) ----
  if (signatures) {
    if (y + 70 > LIM()) startPage();
    y += 34;
    const sw = (AV - 80) / 3;
    [tx("prepared", hl), tx("confirmed", hl), tx("date", hl)].forEach((lab, i) => {
      const x = MX + i * (sw + 40);
      colour(pdf, "draw", INK); pdf.setLineWidth(0.7); pdf.line(x, y, x + sw, y);
      tt.font(false); pdf.setFontSize(8); colour(pdf, "text", MUTED); pdf.text(lab, x, y + 4, { baseline: "top" });
    });
  }
}

// opts: { entries, stages, from, to, repeatDate, summary, headerLang: "zh" | "en" | "both", customers }
export async function exportProductionPdf({ entries, stages, from, to, repeatDate = false, summary = false, headerLang = "en", customers = [] }) {
  const hl = headerLang;
  const picked = pickEntries(entries, { stages, from, to });
  const order = STAGE_KEYS.filter((k) => stages.includes(k));
  const periodText = !from && !to ? tx("allDates", hl) : from && from === to ? from : `${from || "…"} – ${to || "…"}`;

  // 1) what is printed (strings only)
  const reports = [];
  order.forEach((k) => {
    const list = picked.filter((e) => e.stage === k);
    if (!list.length) return;
    const t = TITLE[k];
    const rows = list.reduce((s, e) => s + Math.max(e.lines.length, 1), 0);
    reports.push({
      title: hl === "en" ? t[1] : hl === "both" ? `${t[0]}  ${t[1]}` : t[0],
      meta: [[tx("period", hl), periodText], [tx("days", hl), String(new Set(list.map((e) => e.date)).size)], [tx("rows", hl), String(rows)]],
      model: stageModel(STAGES[k], list, { hl, repeatDate, tr: makeTranslator(hl, customers, k) }),
      signatures: true,
    });
  });
  if (summary && picked.length) {
    reports.push({ title: `${tx("report", hl)} – ${tx("summary", hl)}`, meta: [[tx("period", hl), periodText]], model: summaryModel(picked, order, hl), signatures: false });
  }
  if (!reports.length) return;

  // 2) font: Helvetica for pure English; the Chinese font when the report or its data has Chinese text
  const allText = JSON.stringify(reports);
  const cjk = hl !== "en" || CJK_RE.test(allText);
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape", compress: true });
  if (cjk) {
    pdf.addFileToVFS("NotoSansSC-Regular.ttf", await loadFont());
    pdf.addFont("NotoSansSC-Regular.ttf", "NotoSC", "normal", "normal", "Identity-H");
  }
  const tt = makeText(pdf, cjk ? "cjk" : "latin");
  const logoImg = await loadLogo();

  // 3) draw
  const ctx = { hl, logoImg, pages: 0 };
  reports.forEach((r) => drawReport(pdf, tt, ctx, r));

  // 4) footer on every page: company, page x of y
  const total = pdf.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    colour(pdf, "draw", FAINT); pdf.setLineWidth(0.6); pdf.line(MX, PH - 28, PW - MX, PH - 28);
    tt.font(false); pdf.setFontSize(8); colour(pdf, "text", MUTED);
    pdf.text(`${COMPANY_SHORT} · ${COMPANY_SUB}`, MX, PH - 22, { baseline: "top" });
    pdf.text(hl === "en" ? `Page ${i} of ${total}` : hl === "both" ? `第 ${i} 页 / Page ${i} of ${total}` : `第 ${i} 页 / 共 ${total} 页`, PW - MX, PH - 22, { align: "right", baseline: "top" });
  }
  pdf.setProperties({ title: `${COMPANY_SHORT} - Production`, author: COMPANY_SHORT });
  pdf.save(exportFileName({ stages, from, to }).replace(/\.xlsx$/, ".pdf"));
}