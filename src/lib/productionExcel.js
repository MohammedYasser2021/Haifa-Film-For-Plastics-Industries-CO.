import ExcelJS from "exceljs";
import { SHEET_STYLE } from "./sheetStyles";
import { makeTranslator } from "./exportTranslate";
import { STAGES, STAGE_KEYS, hasVal, num, uid, summarize, wasteOf, SPEC_RE, specLen, inRange } from "./production";

// ---- styles matching the original September production workbook ----
const thin = { style: "thin", color: { argb: "FF000000" } };
const medium = { style: "medium", color: { argb: "FF000000" } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const BORDER_MED = { top: medium, left: medium, bottom: medium, right: medium };
const FILL = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

// Original palette from 吹塑投产 / 印刷投产 / 涂布投产
const C = {
  // Exact colours from original September workbook
  green:  "FF92D050",   // blow: date / plan / output
  yellow: "FFFFFF00",   // blow: material issue
  pink:   "FFFADADE",   // waste column
  // print: theme accent1 (#4874CB) + tint 0.6  => B5C7EA
  // print: theme accent4 (#75BD42) + tint 0.8  => E3F1D9
  blue:   "FFB5C7EA",   // print material group + coat all headers
  blue2:  "FFE3F1D9",   // print output group
  white:  "FFFFFFFF",
  light:  "FFF2F2F2",   // subtle alt row
  total:  "FFE2E8F0",
};

// Blown-film sheet only (taken from 吹塑投产 of the head-office workbook): printed page header / footer, closed outer frame, filter on the heading row.
// zh = the original texts, en = their translation.   Other stages: not set here (unchanged).
const PRINT_TEXT = {
  blow: { zh: ["吹膜投产表", "确认人（签字）："], en: ["Blown Film Production Sheet", "Confirmed by (signature):"] },
  print: { zh: ["印刷投产表", "确认人（签字）"], en: ["Printing Production Sheet", "Confirmed by (signature)"] },
  coat: { zh: ["涂布投产表", "确认人（签字）"], en: ["Coating Production Sheet", "Confirmed by (signature)"] },   // 涂布投产: header 涂布投产表, footer 确认人（签字）   // 印刷投产: header 印刷投产表, footer 确认人（签字） (no colon in the original)
};
// Drop-down lists of the printing sheet (data validation of G3:G250 and K3:K250 in 印刷投产).  Chinese = the original lists; English = the same entries.
const PRINT_LISTS = {
  rawType: { zh: ["透明膜原膜", "蓝膜原膜", "填充蓝膜原膜", "绿膜原膜", "印字膜原膜", "黑白膜原膜", "乳白膜原膜", "PVC原膜"],
             en: ["Clear White", "Blue", "Filled Blue", "Green", "Logo", "B & W", "Milky White", "PVC"] },
  outType: { zh: ["透明印字膜", "绿膜印字膜", "乳白印字膜", "黑白印字膜", "PVC印字膜", "透明膜电晕", "蓝膜印字膜"],
             en: ["Clear White Logo", "Green Logo", "Milky White Logo", "B & W Logo", "PVC Logo", "Clear White Corona", "Blue Logo"] },
};

// ONE look for all three sheets (printing / coating / blowing) = the coating sheet's sizes:  1st heading row 13 pt, 2nd heading row 12 pt, body 11.2 pt, zoom 85 %
const FS = { head1: 12, head2: 12, body: 12 };   // ONE size for the whole sheet
const FONT = "宋体";                                // ONE (Chinese) font for the whole sheet - never Calibri / Arial
const ZOOM = 85;
const LH = 1.32;   // line height = font size x LH (pt)

// number of lines a text takes in a wrapped cell (column width in Excel units).  Latin char ~0.95 unit @10pt, Chinese char ~1.9 unit @10pt.
const CJK = "\\u2e80-\\u9fff\\uff00-\\uffef\\u3000-\\u303f";
const CJK_RE = new RegExp(`[${CJK}]`);
const TOKEN_RE = new RegExp(`[${CJK}]|[^\\s${CJK}]+|\\s+`, "g");
const charW = (ch, fs) => (CJK_RE.test(ch) ? 1.9 : 0.95) * fs / 10;
const textLines = (text, width, fs) => {
  const cap = Math.max(3, (width || 9) - 1);
  let total = 0;
  String(text ?? "").split("\n").forEach((part) => {
    let lines = 1, cur = 0;
    (part.match(TOKEN_RE) || []).forEach((t) => {
      const w = [...t].reduce((x, ch) => x + charW(ch, fs), 0);
      if (/^\s+$/.test(t)) { cur += w; return; }
      if (cur + w <= cap) { cur += w; return; }
      if (cur > 0) { lines++; cur = 0; }                       // move the word to the next line
      if (w > cap) { lines += Math.ceil(w / cap) - 1; cur = w % cap; } else cur = w;   // a word longer than the column is cut by Excel
    });
    total += lines;
  });
  return total;
};

// ---- automatic column widths: widest heading line / widest cell text of each column, within [MIN_W, MAX_*] (Excel units at the sheet font) ----
const MIN_W = 8, MAX_HEAD_W = 36, MAX_BODY_W = 40, PAD_W = 2.5;
const textW = (text, fs, bold) => Math.max(0, ...String(text ?? "").split("\n").map((ln) => [...ln].reduce((x, ch) => x + charW(ch, fs), 0))) * (bold ? 1.08 : 1);

const TOTAL_MARK = "合计 Total";   // first cell of the totals row; the importer skips such a row
const utc = (iso) => new Date(`${iso}T00:00:00Z`);
const byDate = (a, b) => a.date.localeCompare(b.date) || STAGE_KEYS.indexOf(a.stage) - STAGE_KEYS.indexOf(b.stage);

export const pickEntries = (entries, { stages, from, to }) =>
  entries.filter((e) => stages.includes(e.stage) && inRange(e.date, { from, to })).sort(byDate);

const headText = (it, headerLang) =>
  headerLang === "en" ? it.en : headerLang === "both" ? `${it.zh}\n${it.en}` : it.zh;

// "2026-09-01" -> "9.1"  (the way the date is written on the paper sheets: month.day, as text)
const mdText = (iso) => { const [, m, d] = iso.split("-"); return `${+m}.${+d}`; };

// =====================================================================  EXPORT  =====
// opts: { entries, stages, from, to, repeatDate, summary, headerLang: "zh" | "en" | "both" }  ->  ExcelJS workbook
export function buildWorkbook({ entries, stages, from, to, repeatDate = false, summary = true, headerLang = "zh", customers = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Production System";
  wb.created = new Date();
  const picked = pickEntries(entries, { stages, from, to });
  const order = STAGE_KEYS.filter((k) => stages.includes(k));
  if (summary && order.length) addSummary(wb, picked, order, headerLang);
  order.forEach((k) => addStageSheet(wb, STAGES[k], picked.filter((e) => e.stage === k), { repeatDate, headerLang, totals: summary, tr: makeTranslator(headerLang, customers, k) }));
  return wb;
}

// ExcelJS style objects built from the spec taken out of the original workbook (lib/sheetStyles.js)
const bdr = (x) => (x ? { style: x, color: { argb: "FF000000" } } : undefined);
const applyStyle = (cell, s, { fs, wrap, own } = {}) => {
  // own = the sheet keeps the font name / size of the original cell (coating); the others use ONE font for the whole sheet
  cell.font = { name: own && s.fn ? s.fn : FONT, size: own && s.fs ? s.fs : fs ?? FS.body, bold: s.fb, ...(s.fc ? { color: { argb: s.fc } } : {}) };
  cell.fill = s.fill ? FILL(s.fill) : { type: "pattern", pattern: "none" };
  cell.border = { left: bdr(s.bd[0]), right: bdr(s.bd[1]), top: bdr(s.bd[2]), bottom: bdr(s.bd[3]) };
  if (!(own && s.noal)) cell.alignment = { horizontal: "center", vertical: "middle", wrapText: wrap ?? s.wrap };   // (coating: the cells of the original that have no alignment keep none)
  if (s.nf && s.nf !== "General") cell.numFmt = s.nf;
};

function addStageSheet(wb, st, list, { repeatDate, headerLang, totals, tr = (_k, v) => v }) {
  const SP = SHEET_STYLE[st.key];
  // Sheet name follows header language (Chinese original names, or English)
  const sheetName = headerLang === "zh" ? SP.sheetZh : SP.sheetEn;   // "Blown Film Production" / "Printing Production" / "Coating Production"
  const ws = wb.addWorksheet(sheetName);
  const n = st.layout.length;
  // Bigger (unified) font + English / bilingual text are wider than the original Chinese 10 pt sheet: printing sheet columns get more room so nothing is cut
  let W = SP.widths.slice();   // replaced by the automatic widths once the data rows are written (see "column widths" below)
  const inGroup = (i) => st.groups.find((g) => i >= g.from && i <= g.to);

  // ---- two header rows: every cell takes its style from the original sheet; zh texts are the original texts ----
  // ORDER MATTERS: values first, then the style of EVERY header cell, and only then the merges.  (Styling after merging lets the style of the
  // last cell of a merged range overwrite the first one - the heading lost its fill / bold / font size.)
  st.layout.forEach((it, i) => {
    const g = inGroup(i);
    const top = ws.getCell(1, i + 1);
    const low = ws.getCell(2, i + 1);
    const o1 = SP.head[0][i], o2 = SP.head[1][i];
    const txt = (o, fallback) => (!o.v ? fallback : headerLang === "zh" ? o.vz || fallback : headerLang === "both" ? `${o.vz || ""}\n${o.v}` : o.v);   // en = the English workbook texts, zh = the original Chinese ones
    if (g) {
      if (i === g.from) top.value = txt(o1, headText(g, headerLang));
      low.value = txt(o2, headText(it, headerLang));
    } else {
      top.value = txt(o1, headText(it, headerLang));
    }
  });
  const exact = st.key === "print" && headerLang === "zh";   // copy of the factory's printing sheet
  const own = st.key === "coat" || exact;   // coating = copy of the head-office sheet, cell by cell
  for (let c = 0; c < n; c++) { applyStyle(ws.getCell(1, c + 1), SP.head[0][c], { fs: FS.head1, own }); applyStyle(ws.getCell(2, c + 1), SP.head[1][c], { fs: FS.head2, own }); }
  st.layout.forEach((it, i) => { if (!inGroup(i)) ws.mergeCells(1, i + 1, 2, i + 1); });
  st.groups.forEach((g) => ws.mergeCells(1, g.from + 1, 1, g.to + 1));
  // ---- data rows: one block of rows per day; date / materials / signer only on first row of the day ----
  let row = 3;
  const bodyRows = [];   // { row, txts } - heights are set once the automatic column widths are known
  list.forEach((e) => {
    // coating: glue / cross-linker / mesh keep the ROW they were written on (e.mats._rows = [{ i: row index in the day, glue105, glue108, xlink, mesh }]);
    // days saved without row detail (typed in the form) show the day's values on the first row, as before
    const matRows = st.key === "coat" && Array.isArray(e.mats?._rows) && e.mats._rows.length ? e.mats._rows : null;
    const sheet = exact && Array.isArray(e.mats?._sheet) ? e.mats._sheet : [];
    // the numbers go back to their own rows only while they still add up to the day's values (not edited since the import)
    const keep = sheet.length > 0 && st.mats.every((mt) => Math.abs(sheet.reduce((a, x) => a + (typeof x.v?.[mt.k] === "number" ? x.v[mt.k] : 0), 0) - num(e.mats[mt.k])) < 1e-6);
    const count = Math.max(e.lines.length, matRows ? Math.max(...matRows.map((x) => x.i)) + 1 : 0, 1);
    for (let j = 0; j < count; j++) {
      const ln = e.lines[j] || {};
      const sr = sheet.find((x) => x.i === j);
      for (let g = 0; g < (sr?.gap || 0); g++) { for (let c = 1; c <= n; c++) applyStyle(ws.getCell(row, c), SP.body[c - 1], { own }); bodyRows.push({ row: row++, txts: [] }); }
      const isFirst = j === 0;
      const txts = [];
      st.layout.forEach((it, i) => {
        const cell = ws.getCell(row, i + 1);
        let v = null;
        if (it.t === "date") {
          if (isFirst || repeatDate || sr?.date) v = mdText(e.date);   // text "9.1", exactly like the sheet (the importer reads it back)
        } else if (it.t === "mat") {
          if (matRows) { const rv = matRows.find((x) => x.i === j)?.[it.k]; if (hasVal(rv)) v = /^\d+(\.\d+)?$/.test(String(rv).trim()) ? Number(rv) : rv; }   // "30" typed in the mesh box -> the number 30, like the sheet
          else if (keep) v = sr?.v?.[it.k] ?? null;
          else if (isFirst && hasVal(e.mats[it.k])) v = e.mats[it.k];
          else if (typeof sr?.v?.[it.k] === "boolean") v = sr.v[it.k];
        } else if (it.t === "signer") {
          if (isFirst && e.signer) v = e.signer;
        } else if (it.t === "line") {
          const kind = it.k === "waste" || it.k === "note" ? "note" : st.key === "print" && it.k === "rawType" ? "rawcat" : st.lines.find((f) => f.k === it.k)?.kind;
          v = hasVal(ln[it.k]) ? tr(kind, ln[it.k]) : null;   // film types / customers / notes follow the language of the headings
        }
        cell.value = v;   // blank columns intentionally left empty
        applyStyle(cell, SP.body[i], { fs: FS.body, wrap: exact ? undefined : st.key !== "coat", own });   // wrap: long text goes to a 2nd line inside the cell instead of running into the next cell / out of the table (coating: no wrap, like the original)
        if (sr?.big) cell.font = { ...cell.font, size: 12 };
        if (sr?.hl?.includes(i)) cell.fill = FILL(C.yellow);
        if (v != null) txts[i] = String(v);
      });
      bodyRows.push({ row, txts });
      row++;
    }
  });

  // ---- totals row: NOT in the original sheet -> only when the "summary" option is ticked (importer skips TOTAL_MARK) ----
  if (totals && list.length) {
    const first = 3;
    const last = row - 1;
    const tr = row;
    st.layout.forEach((it, i) => {
      const cell = ws.getCell(tr, i + 1);
      cell.font = { name: FONT, bold: true, size: FS.body };
      cell.fill = FILL(C.total);
      cell.border = BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: i === 0 };   // "合计 Total" must fit the narrow date column
      const isNumericMat = it.t === "mat" && !st.mats.find((m) => m.k === it.k)?.text;
      const isNumericLine = it.t === "line" && st.lines.find((f) => f.k === it.k)?.kind === "num";
      if (i === 0) cell.value = TOTAL_MARK;
      if (isNumericMat || isNumericLine) {
        const col = ws.getColumn(i + 1).letter;
        const result = list.reduce(
          (s, e) => s + (it.t === "mat" ? num(e.mats[it.k]) : e.lines.reduce((a, ln) => a + num(ln[it.k]), 0)),
          0
        );
        cell.value = { formula: `SUM(${col}${first}:${col}${last})`, result };
      }
    });
    ws.getRow(tr).height = 34;
  }

  // ---- blown-film sheet: closed medium outer frame (the original has it round the top of the table), filter A2:O<last row>, page header / footer ----
  if (st.key === "blow") {
    const lastRow = Math.max(row - 1, 2);                       // last DATA row
    const lastAll = totals && list.length ? row : lastRow;      // incl. the totals row, when there is one
    for (let r = 3; r <= lastAll; r++) {
      const l = ws.getCell(r, 1), rt = ws.getCell(r, n);
      l.border = { ...l.border, left: medium };
      rt.border = { ...rt.border, right: medium };
    }
    for (let c = 1; c <= n; c++) { const b = ws.getCell(lastAll, c); b.border = { ...b.border, bottom: medium }; }
    ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: Math.max(lastRow, 3), column: n - 1 } };   // A2:O.. - like the original (the last column, waste, is outside the filter)
    const pt = PRINT_TEXT.blow, both = (i) => `${pt.zh[i]} ${pt.en[i]}`;
    const [hd, ft] = headerLang === "zh" ? pt.zh : headerLang === "en" ? pt.en : [both(0), both(1)];
    ws.headerFooter = { oddHeader: `&C${hd}`, oddFooter: `&C${ft}` };
  }

  // ---- printing sheet (印刷投产): page header / footer, drop-downs of the two film columns, print area, headings repeated on every printed page ----
  if (st.key === "print") {
    const pt = PRINT_TEXT.print, both = (i) => `${pt.zh[i]} ${pt.en[i]}`;
    const [hd, ft] = headerLang === "zh" ? pt.zh : headerLang === "en" ? pt.en : [both(0), both(1)];
    ws.headerFooter = { oddHeader: `&C${hd}`, oddFooter: `&C${ft}` };
    const lastAll = Math.max(totals && list.length ? row : row - 1, 250);   // like the original: the lists cover the rows below the data too
    if (headerLang !== "both") {
      st.layout.forEach((it, i) => {
        const items = it.t === "line" ? PRINT_LISTS[it.k]?.[headerLang] : null;
        if (!items) return;
        const col = ws.getColumn(i + 1).letter;
        ws.dataValidations.add(`${col}3:${col}${lastAll}`, { type: "list", allowBlank: true, showErrorMessage: false, formulae: [`"${items.join(",")}"`] });   // a list to pick from - other texts stay allowed
      });
    }
    ws.pageSetup.printTitlesRow = "1:2";
  }

  // ---- coating sheet (涂布投产): page header / footer of the original ----
  if (st.key === "coat") {
    const pt = PRINT_TEXT.coat, both = (i) => `${pt.zh[i]} ${pt.en[i]}`;
    const [hd, ft] = headerLang === "zh" ? pt.zh : headerLang === "en" ? pt.en : [both(0), both(1)];
    ws.headerFooter = { oddHeader: `&C${hd}`, oddFooter: `&C${ft}` };
  }

  // ---- column widths, page setup and view ----
  // automatic widths: the full heading (longest line) and the widest cell text, never below MIN_W, never above the caps (longer text wraps).
  // A group heading (merged over several columns) only has to fit into the SUM of its columns - the missing width is shared out.
  {
    const w = st.layout.map((it, i) => {
      const g = inGroup(i);
      const head = g ? ws.getCell(2, i + 1).value : ws.getCell(1, i + 1).value;
      const hw = Math.min(MAX_HEAD_W, textW(head, FS.head2, true) + PAD_W);
      const bw = Math.min(MAX_BODY_W, Math.max(0, ...bodyRows.map((r) => (r.txts[i] ? textW(r.txts[i], FS.body) : 0))) + PAD_W);
      return Math.max(i === 0 ? 9 : MIN_W, hw, bw);
    });
    st.groups.forEach((g) => {
      const need = textW(ws.getCell(1, g.from + 1).value, FS.head1, true) + PAD_W;
      const have = w.slice(g.from, g.to + 1).reduce((a, b) => a + b, 0);
      if (need > have) for (let i = g.from; i <= g.to; i++) w[i] += (need - have) / (g.to - g.from + 1);
    });
    W = w.map((x) => Math.round(x * 10) / 10);
  }
  if (exact) W = SP.widths.map((base, i) => {   // the factory widths, widened only where a text would not fit in its cell
    let need = base;
    bodyRows.forEach(({ row: r, txts }) => { if (txts[i] != null) need = Math.max(need, textW(txts[i], ws.getCell(r, i + 1).font.size, false) * 1.1 + 2); });
    return Math.round(need * 10) / 10;
  });
  for (let i = 0; i < n; i++) ws.getColumn(i + 1).width = W[i] || 9;
  // heading heights: enough lines for the longest wrapped heading at the unified font (English / bilingual headings are longer than the Chinese ones)
  const h1 = headerLang === "both" ? 40 : Math.max(SP.headH[0], 26);
  ws.getRow(1).height = st.key === "coat" && headerLang !== "both" ? SP.headH[0] : h1;
  let need2 = Math.max(SP.headH[1], headerLang === "both" ? 52 : 0);
  const hiddenCol = (i) => st.key === "coat" && (st.layout[i].t === "blank" || (st.layout[i].t === "signer" && !list.some((e) => e.signer)));   // columns the original hides
  st.layout.forEach((it, i) => {
    if (st.key === "coat" && (headerLang === "zh" || hiddenCol(i))) return;   // the original heights (30 / 47.25) are kept for the original headings
    if (inGroup(i)) need2 = Math.max(need2, textLines(ws.getCell(2, i + 1).value, W[i], FS.head2) * FS.head2 * LH + 6);
    else need2 = Math.max(need2, textLines(ws.getCell(1, i + 1).value, W[i], FS.head1) * FS.head1 * LH + 6 - h1);   // merged over both rows
  });
  ws.getRow(2).height = exact ? SP.headH[1] : need2;

  bodyRows.forEach(({ row: r, txts }) => {
    let need = 1;
    txts.forEach((t, i) => {
      if (t == null || typeof ws.getCell(r, i + 1).value === "number") return;
      const lines = textLines(t, W[i], FS.body);
      need = Math.max(need, lines);
      if (st.key === "coat" && lines > 1) ws.getCell(r, i + 1).alignment = { ...ws.getCell(r, i + 1).alignment, wrapText: true };   // coating does not wrap, except text longer than the column cap
    });
    ws.getRow(r).height = st.key === "coat" && need === 1 ? SP.rowH : Math.max(SP.rowH, Math.ceil(need * FS.body * LH + 5));   // coating: 30 pt on every row, exactly like the original
  });
  if (exact) {   // same row heights as the factory sheet, empty ruled rows down to row 250
    bodyRows.forEach(({ row: r }) => { ws.getRow(r).height = 36; });
    for (let r = 1; r <= row; r++) for (let c = 1; c <= n; c++) { const x = ws.getCell(r, c); x.alignment = { ...x.alignment, horizontal: "center", vertical: "middle", wrapText: true }; }
    for (let r = ws.rowCount + 1; r <= 250; r++) { for (let c = 1; c <= n; c++) applyStyle(ws.getCell(r, c), SP.body[c - 1], { own }); ws.getRow(r).height = 27; }
  }
  // blown-film sheet: the original hides the empty "原膜品规 / Grade" column and the "重量 / Weight" column (not used on the floor).
  // The weight column is only hidden while it holds no data, so nothing recorded is ever hidden.
  if (st.key === "blow") {
    st.layout.forEach((it, i) => {
      const used = it.t === "line" && list.some((e) => e.lines.some((ln) => hasVal(ln[it.k])));
      if (it.t === "blank" || (it.k === "weight" && !used)) ws.getColumn(i + 1).hidden = true;
    });
  }
  // coating: the original hides "原膜品类型号规格", the signer column and "成品膜".  The signer column is only hidden while nobody signed, so nothing recorded is ever hidden.
  if (st.key === "coat") {
    st.layout.forEach((it, i) => { if (hiddenCol(i)) ws.getColumn(i + 1).hidden = true; });
    if (SP.defW) ws.properties.defaultColWidth = SP.defW;
    for (let i = 0; i < n; i++) ws.getColumn(i + 1).font = { name: FONT, size: FS.body };   // empty cells of the columns have the sheet font too (the original styles whole columns)
  }
  ws.properties.defaultRowHeight = SP.defH;
  ws.views = [{ zoomScale: ZOOM, zoomScaleNormal: ZOOM }];   // no frozen panes in the original
  ws.pageSetup = { ...ws.pageSetup, orientation: "landscape", paperSize: 9, scale: Math.floor(SP.scale * SP.widths.reduce((a, b) => a + b, 0) / W.reduce((a, b) => a + (b || 9), 0)) };   // wider columns (English) -> smaller scale, so the sheet still fits one page width
  ws.pageSetup.margins = SP.margins;
  if (exact) { ws.views = [{ zoomScale: 115, zoomScaleNormal: 115 }]; ws.pageSetup.scale = Math.floor(65 * SP.widths.reduce((a, b) => a + b, 0) / W.reduce((a, b) => a + b, 0)); }
}

// one line per day, the main numbers of each selected stage side by side
function addSummary(wb, picked, order, headerLang) {
  const ws = wb.addWorksheet(headerLang === "en" ? "Summary" : "汇总");
  const days = [...new Set(picked.map((e) => e.date))].sort();
  const cols = [];
  order.forEach((k) => STAGES[k].sumCols.forEach(([lab], i) => cols.push({ k, i, lab })));
  const L = {
    p_rolls: ["卷数", "Rolls"],
    p_outMeters: ["产出米数", "Output meters"],
    p_matKg: ["领料合计(KG)", "Materials (kg)"],
    p_rawMeters: ["领用米数", "Raw meters used"],
    p_tubes: ["管子/卷数", "Tubes"],
  };
  const lab = (c) => (headerLang === "en" ? L[c][1] : headerLang === "both" ? `${L[c][0]}\n${L[c][1]}` : L[c][0]);
  const fontName = FONT;

  ws.mergeCells(1, 1, 2, 1);
  ws.getCell(1, 1).value = headerLang === "en" ? "Date" : "日期";
  let c0 = 2;
  order.forEach((k) => {
    const cnt = STAGES[k].sumCols.length;
    ws.mergeCells(1, c0, 1, c0 + cnt - 1);
    ws.getCell(1, c0).value =
      headerLang === "en" ? STAGES[k].en : headerLang === "both" ? `${STAGES[k].zh} ${STAGES[k].en}` : STAGES[k].zh;
    c0 += cnt;
  });
  cols.forEach((c, i) => {
    ws.getCell(2, i + 2).value = lab(c.lab);
  });
  for (let r = 1; r <= 2; r++) {
    for (let c = 1; c <= cols.length + 1; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: fontName, bold: true, size: FS.body, color: { argb: "FF000000" } };
      cell.fill = FILL(C.green);
      cell.border = BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    }
  }
  ws.getRow(1).height = 24;
  ws.getRow(2).height = headerLang === "both" ? 34 : 24;

  days.forEach((d, ri) => {
    const r = 3 + ri;
    const dc = ws.getCell(r, 1);
    dc.value = utc(d);
    dc.numFmt = "yyyy-mm-dd";
    cols.forEach((c, i) => {
      const es = picked.filter((e) => e.stage === c.k && e.date === d);
      const v = es.length ? STAGES[c.k].sumCols[c.i][1](summarize(c.k, es)) : null;
      const cell = ws.getCell(r, i + 2);
      cell.value = v || null;
      cell.numFmt = "#,##0.##";
    });
    for (let c = 1; c <= cols.length + 1; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: fontName, size: FS.body };
      cell.border = BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle" };
      if (ri % 2 === 1) cell.fill = FILL(C.light);
    }
  });
  if (days.length) {
    const tr = 3 + days.length;
    ws.getCell(tr, 1).value = TOTAL_MARK;
    cols.forEach((c, i) => {
      const col = ws.getColumn(i + 2).letter;
      const result = days.reduce((s, d) => {
        const es = picked.filter((e) => e.stage === c.k && e.date === d);
        return s + (es.length ? STAGES[c.k].sumCols[c.i][1](summarize(c.k, es)) : 0);
      }, 0);
      const cell = ws.getCell(tr, i + 2);
      cell.value = { formula: `SUM(${col}3:${col}${tr - 1})`, result };
      cell.numFmt = "#,##0.##";
    });
    for (let c = 1; c <= cols.length + 1; c++) {
      const cell = ws.getCell(tr, c);
      cell.font = { name: fontName, bold: true, size: FS.body };
      cell.fill = FILL(C.total);
      cell.border = BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
  }
  // automatic widths: full heading of every column (stage titles must fit into the sum of their columns) and the widest value
  const sw = [Math.max(13, textW(ws.getCell(1, 1).value, FS.body, true) + PAD_W, 10 + PAD_W)];
  cols.forEach((c, i) => {
    const vals = days.map((_, ri) => ws.getCell(3 + ri, i + 2).value).filter((v) => typeof v === "number").map((v) => v.toLocaleString("en-US", { maximumFractionDigits: 2 }));
    sw.push(Math.max(MIN_W, Math.min(MAX_HEAD_W, textW(ws.getCell(2, i + 2).value, FS.body, true) + PAD_W), ...vals.map((x) => textW(x, FS.body) + PAD_W), days.length ? textW(vals.length ? "0,000,000" : "", FS.body) + PAD_W : 0));
  });
  let c1 = 1;
  order.forEach((k) => {
    const cnt = STAGES[k].sumCols.length;
    const need = textW(ws.getCell(1, c1 + 1).value, FS.body, true) + PAD_W;
    const have = sw.slice(c1, c1 + cnt).reduce((a, b) => a + b, 0);
    if (need > have) for (let i = c1; i < c1 + cnt; i++) sw[i] += (need - have) / cnt;
    c1 += cnt;
  });
  sw.forEach((w, i) => { ws.getColumn(i + 1).width = Math.round(w * 10) / 10; });
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: 2 }];
}

export function exportFileName({ stages, from, to }) {
  const tag = STAGE_KEYS.every((k) => stages.includes(k)) ? "all" : STAGE_KEYS.filter((k) => stages.includes(k)).join("-");
  const range = !from && !to ? "all-dates" : from && from === to ? from : `${from || "start"}_${to || "end"}`;
  return `production_${tag}_${range}.xlsx`;
}

// browser download
export async function exportProduction(opts) {
  const buf = await buildWorkbook(opts).xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = exportFileName(opts);
  a.click();
  URL.revokeObjectURL(a.href);
}

// =====================================================================  IMPORT  =====
const cellVal = (v) =>
  v && typeof v === "object" && !(v instanceof Date)
    ? v.result ?? v.text ?? (v.richText ? v.richText.map((x) => x.text).join("") : null)
    : v;
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
const validIso = (y, mo, d) => {
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
};
const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// "9.1" (month.day, the way the sheets are written), "2026-09-01", a real Excel date.  -> { iso } | { iso, guess } | { bad }
export function parseDateCell(v, year) {
  if (v instanceof Date) return { iso: v.toISOString().slice(0, 10) };
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return validIso(+m[1], +m[2], +m[3]) ? { iso: iso(+m[1], +m[2], +m[3]) } : { bad: true };
  m = s.match(/^(\d{1,2})[./-](\d{1,2})$/);
  if (m) {
    const mo = +m[1],
      d = +m[2];
    if (!validIso(year, mo, d)) return { bad: true };
    return typeof v === "number" ? { iso: iso(year, mo, d), guess: true } : { iso: iso(year, mo, d) };
  }
  return { bad: true };
}

export function stageOfSheet(name) {
  const s = String(name);
  if (/吹塑|blow/i.test(s)) return "blow";
  if (/印刷|print/i.test(s)) return "print";
  if (/涂布|coat/i.test(s)) return "coat";
  return null;
}

// ---- which sheet column holds which field: found by the HEADING TEXT (Chinese or English), so sheets with extra / missing columns still import ----
// (the head-office coating sheet has 17 columns - extra "原膜品类型号规格" and "成品膜" - while the sheet this system exports has 14)
const SIGNER_KEYS = ["领料人签字", "issuedbysignature", "issuedby"].map(norm);
const TOTAL_ROW = /^\s*(合\s*计|小\s*计|总\s*计|total|subtotal|sum)/i;
const colHeadText = (ws, c) => {
  const g = (r) => { const v = cellVal(ws.getRow(r).getCell(c).value); return hasVal(v) ? norm(v) : ""; };
  return g(2) || g(1);
};
export function mapColumns(ws, stage) {
  const st = STAGES[stage], SP = SHEET_STYLE[stage];
  const nCols = Math.max(ws.columnCount, st.layout.length);
  const heads = Array.from({ length: nCols }, (_, c) => colHeadText(ws, c + 1));
  const inGroup = (i) => st.groups.some((g) => i >= g.from && i <= g.to);
  const keysOf = (it, i) => [it.zh, it.en, SP.head[1][i]?.v, SP.head[1][i]?.vz, ...(inGroup(i) ? [] : [SP.head[0][i]?.v, SP.head[0][i]?.vz])].map(norm).filter(Boolean);
  const colOf = st.layout.map(() => null);
  const used = new Set([0]);
  colOf[0] = 0;   // the date is always the first column
  let wanted = 0, found = 0;
  st.layout.forEach((it, i) => {
    if (i === 0 || it.t === "blank") return;
    wanted++;
    const keys = keysOf(it, i);
    const c = heads.findIndex((h, ci) => h && !used.has(ci) && keys.includes(h));
    if (c >= 0) { used.add(c); colOf[i] = c; found++; }
  });
  if (found < Math.ceil(wanted * 0.6)) return { colOf: st.layout.map((_, i) => i), signerCol: null };   // no readable headings -> the old fixed positions
  let signerCol = st.layout.findIndex((it) => it.t === "signer");
  signerCol = signerCol >= 0 && colOf[signerCol] != null ? null : heads.findIndex((h, ci) => h && !used.has(ci) && SIGNER_KEYS.includes(h));   // signer column the layout does not have (coating)
  return { colOf, signerCol: signerCol >= 0 ? signerCol : null };
}

// buffer -> { entries (one per stage+day, with `issues`), found: {blow:{days,rows},..} }
export async function parseWorkbook(buffer, { year }) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const entries = new Map();
  const found = {};
  wb.eachSheet((ws) => {
    const stage = stageOfSheet(ws.name);
    if (!stage) return;
    const st = STAGES[stage];
    found[stage] = { rows: 0 };
    let cur = null, gap = 0;
    const { colOf, signerCol } = mapColumns(ws, stage);
    for (let r = 3; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const vals = st.layout.map((_, i) => (colOf[i] == null ? null : cellVal(row.getCell(colOf[i] + 1).value)));
      const extraSigner = signerCol == null ? null : cellVal(row.getCell(signerCol + 1).value);
      if (vals.every((v) => !hasVal(v) || v === false) && !hasVal(extraSigner)) { gap++; continue; }
      if (typeof vals[0] === "string" && (vals[0].startsWith(TOTAL_MARK) || TOTAL_ROW.test(vals[0]))) continue;   // a totals row of the sheet is never data
      const issues = [];
      const addIssue = (code, level, ...args) => issues.push({ code, level, args });

      if (hasVal(vals[0])) {
        const d = parseDateCell(vals[0], year);
        if (d.bad) addIssue("badDate", "warn", r, String(vals[0]).trim());
        else {
          cur = d.iso;
          if (d.guess) addIssue("dateGuess", "warn", r, String(vals[0]), d.iso);
        }
      }
      if (!cur) {
        entries.set(
          `noDate|${stage}`,
          entries.get(`noDate|${stage}`) || { id: uid(), stage, date: "", mats: {}, signer: "", notes: "", lines: [], issues: [] }
        );
        if (!entries.get(`noDate|${stage}`).issues.length)
          entries.get(`noDate|${stage}`).issues.push({ code: "noDate", level: "error", args: [r] });
        continue;
      }
      const key = `${stage}|${cur}`;
      if (!entries.has(key))
        entries.set(key, { id: uid(), stage, date: cur, mats: {}, signer: "", notes: "", lines: [], issues: [] });
      const e = entries.get(key);
      issues.forEach((x) => e.issues.push(x));

      if (hasVal(extraSigner) && typeof extraSigner !== "boolean" && !e.signer) e.signer = String(extraSigner).trim();
      const line = {};
      if (stage === "print") {   // where each value sits on the sheet: materials / ticks per row, repeated date, empty rows, yellow marks
        const sr = { i: e.lines.length }, v = {}, hl = [];
        st.layout.forEach((it, i) => {
          if (colOf[i] == null) return;
          if (it.t === "mat" && (typeof vals[i] === "boolean" || (hasVal(vals[i]) && Number.isFinite(Number(vals[i]))))) v[it.k] = typeof vals[i] === "boolean" ? vals[i] : Number(vals[i]);
          if (row.getCell(colOf[i] + 1).fill?.fgColor?.argb === "FFFFFF00") hl.push(i);
        });
        if (hasVal(vals[0]) && e.lines.length) sr.date = 1;
        if (row.getCell((colOf[6] ?? 6) + 1).font?.size === 12) sr.big = 1;
        if (gap && (e.lines.length || entries.size > 1)) sr.gap = gap;
        if (Object.keys(v).length) sr.v = v;
        if (hl.length) sr.hl = hl;
        if (Object.keys(sr).length > 1) (e.mats._sheet = e.mats._sheet || []).push(sr);
        gap = 0;
      }
      const rowMats = {};   // coating: the glue / mesh values of THIS row
      st.layout.forEach((it, i) => {
        let v = vals[i];
        if (!hasVal(v) || typeof v === "boolean") return;   // TRUE / FALSE cells are leftovers of the sheet (not data): skipped, no warning
        if (it.t === "mat") {
          const mt = st.mats.find((x) => x.k === it.k);
          if (mt.text && v instanceof Date) v = `${v.getUTCHours()}:${v.getUTCMinutes()}`;   // a mesh ratio typed "6:1" is stored by Excel as the time 06:01 -> back to the text "6:1"
          if (mt.text) { e.mats[it.k] = hasVal(e.mats[it.k]) ? `${e.mats[it.k]} / ${String(v).trim()}` : String(v).trim(); rowMats[it.k] = String(v).trim(); }
          else if (typeof v !== "boolean" && Number.isFinite(Number(String(v).replace(/,/g, "")))) {
            e.mats[it.k] = (e.mats[it.k] || 0) + num(v); rowMats[it.k] = num(v);
          }
          else e.issues.push({ code: "badNum", level: "warn", args: [r, String(v).trim().toUpperCase()] });
        } else if (it.t === "signer") {
          if (!e.signer) e.signer = String(v).trim();
        } else if (it.t === "line") {
          const f = st.lines.find((x) => x.k === it.k);
          if (f.kind === "num") {
            if (typeof v === "boolean") e.issues.push({ code: "badNum", level: "warn", args: [r, String(v).toUpperCase()] });
            else if (Number.isFinite(Number(String(v).replace(/,/g, "")))) line[it.k] = num(v);
            else {
              line[it.k] = String(v).trim();
              e.issues.push({ code: "badNum", level: "warn", args: [r, String(v).trim()] });
            }
          } else line[it.k] = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();
        }
      });
      if (stage === "coat") {   // every processed row = one line (an empty one when the row only holds glue), so row index = line index
        const idx = e.lines.length;
        if (Object.keys(rowMats).length) (e.mats._rows = e.mats._rows || []).push({ i: idx, ...rowMats });
        e.lines.push(line);
        if (Object.keys(line).length) found[stage].rows++;
      } else if (Object.keys(line).length) {
        e.lines.push(line);
        found[stage].rows++;
      }
    }
  });
  const list = [...entries.values()];
  list.forEach((e) => {
    const rows = e.mats._rows, sheet = e.mats._sheet;
    e.mats = Object.fromEntries(Object.entries(e.mats).filter(([k]) => k !== "_rows" && k !== "_sheet").map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(4) : v]));
    if (sheet) e.mats._sheet = sheet;
    if (rows) e.mats._rows = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" && k !== "i" ? +v.toFixed(4) : v])));
  });
  Object.keys(found).forEach((k) => {
    found[k].days = list.filter((e) => e.stage === k && e.date).length;
  });
  return { entries: list, found };
}

export async function readProductionFile(file, opts) {
  return parseWorkbook(await file.arrayBuffer(), opts);
}

// ---------- checks before saving ----------
const BIG_MAT = 3000; // kg per day: far above anything normal -> almost surely a typing / copy mistake
export function reviewEntries(parsed, { existing, customers }) {
  const byKey = new Map(existing.map((e) => [`${e.stage}|${e.date}`, e]));
  const custMap = new Map();
  customers.forEach((c) => {
    custMap.set(norm(c.nameEn), c.nameEn);
    if (c.nameZh) custMap.set(norm(c.nameZh), c.nameEn);
  });
  const seen = new Set();
  const rows = parsed.map((src) => {
    const e = { ...src, lines: src.lines.map((l) => ({ ...l })) };
    const issues = [...src.issues];
    const st = STAGES[e.stage];
    const add = (code, level, ...args) => issues.push({ code, level, args });

    const unknown = new Set();
    e.lines.forEach((l) => {
      if (l.customer) {
        const hit = custMap.get(norm(l.customer));
        if (hit) l.customer = hit;
        else unknown.add(l.customer);
      }
    });
    if (unknown.size) add("newCust", "warn", [...unknown].slice(0, 4).join(", "));

    st.mats.forEach((mt) => {
      if (!mt.text && num(e.mats[mt.k]) >= BIG_MAT) add("bigMat", "warn", mt.en.replace(/\s*\(kg\)/i, ""), num(e.mats[mt.k]));
    });
    const bad = new Set();
    e.lines.forEach((l) =>
      st.lines
        .filter((f) => f.kind === "spec")
        .forEach((f) => {
          if (l[f.k] && !SPEC_RE.test(l[f.k])) bad.add(String(l[f.k]));
        })
    );
    if (bad.size) add("badSpec", "warn", [...bad].slice(0, 3).join(", "));
    if (e.stage === "blow") {
      const n = e.lines.filter(
        (l) => num(l.rolls) && specLen(l.spec) && num(l.meters) && Math.abs(num(l.rolls) * specLen(l.spec) - num(l.meters)) > 1
      ).length;
      if (n) add("rollsMismatch", "warn", n);
    }

    const key = `${e.stage}|${e.date}`;
    const ex = e.date ? byKey.get(key) : null;
    if (e.date && seen.has(key)) add("dupInFile", "error");
    seen.add(key);
    if (!e.lines.length && !Object.keys(e.mats).length && e.date) add("emptyDay", "error");
    if (ex) e.id = ex.id;
    const status = issues.some((i) => i.level === "error") ? "error" : ex ? "exists" : issues.length ? "review" : "ok";
    return {
      id: `${key}|${e.id}`,
      entry: e,
      issues,
      status,
      existing: !!ex,
      wasteM: e.lines.reduce((s, l) => s + wasteOf(l.waste).m, 0),
    };
  });
  return rows.sort(
    (a, b) => STAGE_KEYS.indexOf(a.entry.stage) - STAGE_KEYS.indexOf(b.entry.stage) || a.entry.date.localeCompare(b.entry.date)
  );
}