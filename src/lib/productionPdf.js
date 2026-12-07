import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import logo from "../assets/logo.png";
import { COMPANY_SHORT, COMPANY_SUB } from "./utils";
import { makeTranslator } from "./exportTranslate";
import { STAGES, STAGE_KEYS, hasVal, num, fmtN, summarize } from "./production";
import { pickEntries, exportFileName } from "./productionExcel";

// ---------------------------------------------------------------------------------------------
//  Production PDF  -  A4 landscape, one report per selected stage (+ optional daily summary).
//  The pages are drawn as HTML (so Chinese / English text always renders correctly), paginated by
//  measuring, then each page is captured and placed in the PDF.
// ---------------------------------------------------------------------------------------------

const PW = 1123, PH = 794;          // A4 landscape at 96 dpi
const TONE = {
  blow:  { dark: "#0c4a6e", mid: "#0284c7", soft: "#e0f2fe", line: "#bae6fd" },
  print: { dark: "#78350f", mid: "#d97706", soft: "#fef3c7", line: "#fde68a" },
  coat:  { dark: "#064e3b", mid: "#059669", soft: "#d1fae5", line: "#a7f3d0" },
};
const FONT = `"Segoe UI", "Helvetica Neue", Arial, "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;

const T = {
  period: ["期间", "Period"], allDates: ["全部日期", "All dates"], generated: ["生成日期", "Generated"],
  days: ["天数", "Days"], rows: ["行数", "Rows"], total: ["合计", "Total"], page: ["第", "Page"], of: ["页 / 共", "of"],
  prepared: ["制表人", "Prepared by"], confirmed: ["确认人（签字）", "Confirmed by (signature)"], date: ["日期", "Date"],
  summary: ["每日汇总", "Daily summary"], rolls: ["卷数", "Rolls"], outMeters: ["产出米数", "Output meters"], matKg: ["领料合计(KG)", "Materials (kg)"],
  rawMeters: ["领用米数", "Raw meters used"], tubes: ["管子/卷数", "Tubes"], report: ["投产报告", "Production Report"], to: ["至", "to"],
};
const TITLE = { blow: ["吹膜投产表", "Blown Film Production Sheet"], print: ["印刷投产表", "Printing Production Sheet"], coat: ["涂布投产表", "Coating Production Sheet"] };
const WD = { zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
const tx = (key, hl) => (hl === "en" ? T[key][1] : hl === "both" ? `${T[key][0]} / ${T[key][1]}` : T[key][0]);
const two = (zh, en, hl) => (hl === "en" ? en : hl === "both" ? `${zh}<br><span class="sub">${en}</span>` : zh);
const wk = (iso, hl) => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return hl === "en" ? WD.en[d] : hl === "both" ? `${WD.zh[d]} ${WD.en[d]}` : WD.zh[d]; };
const headTxt = (it, hl) => (hl === "en" ? esc(it.en) : hl === "both" ? `${esc(it.zh)}<br><span class="sub">${esc(it.en)}</span>` : esc(it.zh));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const CSS = (c) => `
.pg{box-sizing:border-box;width:${PW}px;height:${PH}px;background:#fff;color:#0f172a;font-family:${FONT};display:flex;flex-direction:column;position:relative;overflow:hidden}
.pg *{box-sizing:border-box}
.bar{height:8px;background:linear-gradient(90deg,${c.dark},${c.mid})}
.head{display:flex;align-items:center;gap:18px;padding:16px 30px 12px}
.head img{height:58px;width:auto;object-fit:contain}
.co{line-height:1.15}.co b{font-size:17px;color:${c.dark}}.co span{display:block;font-size:11px;color:#64748b;margin-top:2px}
.ttl{margin-inline-start:auto;text-align:right}
.ttl h1{margin:0;font-size:21px;color:${c.dark};letter-spacing:.2px}.ttl p{margin:3px 0 0;font-size:11.5px;color:#475569}
.rule{height:2px;margin:0 30px;background:${c.line}}
.body{flex:1;min-height:0;overflow:hidden;padding:12px 30px 8px}
.kpis{display:flex;gap:12px;margin-bottom:12px}
.kpi{flex:1;border:1px solid ${c.line};background:${c.soft};border-radius:10px;padding:9px 14px;border-inline-start:5px solid ${c.mid}}
.kpi small{display:block;font-size:10.5px;color:#475569;font-weight:600}.kpi b{display:block;font-size:22px;color:${c.dark};margin-top:2px;font-variant-numeric:tabular-nums}
.sec{font-size:13px;font-weight:700;color:${c.dark};margin:0 0 7px}
table{width:100%;border-collapse:collapse;font-size:10.5px;table-layout:auto}
th{background:${c.dark};color:#fff;font-weight:600;padding:6px 5px;border:1px solid ${c.dark};text-align:center;line-height:1.25}
th.g{background:${c.mid};font-size:11.5px;letter-spacing:.3px}
th.s{background:${c.soft};color:${c.dark};border:1px solid ${c.line}}
th .sub,.sub{font-weight:400;opacity:.8;font-size:9px}
td{padding:5px 6px;border:1px solid #cbd5e1;text-align:center;vertical-align:middle;line-height:1.3}
td.l{text-align:start}td.n{font-variant-numeric:tabular-nums}
tbody.d1 td{background:#f8fafc}
tbody tr:first-child td{border-top:1.6px solid ${c.mid}}
td.dt{font-weight:700;color:${c.dark};white-space:nowrap}td.dt .sub{display:block;color:#64748b;font-weight:500;font-size:9.5px;opacity:1}
td.mat{background:#fffbea}tbody.d1 td.mat{background:#fff7d6}
tr.tot td{background:${c.soft};color:${c.dark};font-weight:700;border-top:2px solid ${c.dark};font-size:11px}
.foot{display:flex;align-items:center;gap:12px;padding:7px 30px 10px;font-size:9.5px;color:#64748b;border-top:1px solid #e2e8f0;margin:6px 30px 0;padding-inline:0}
.foot .c{margin:0 auto;font-weight:600;color:#334155}
.sign{display:flex;gap:40px;margin-top:22px}.sign div{flex:1;border-top:1.3px solid #334155;padding-top:4px;font-size:10.5px;color:#334155}
`;

// ---------- page machinery ----------
function makeBook(host, tone, hl, title, meta) {
  const pages = [];
  const styleEl = document.createElement("style");
  styleEl.textContent = CSS(tone);
  const newPage = (first) => {
    const el = document.createElement("div");
    el.className = "pg";
    el.innerHTML = `<div class="bar"></div>
      <div class="head"><img src="${logo}" alt=""/><div class="co"><b>${esc(COMPANY_SHORT)}</b><span>${esc(COMPANY_SUB)}</span></div>
      <div class="ttl"><h1>${title}</h1><p>${meta}</p></div></div><div class="rule"></div>
      <div class="body"></div>
      <div class="foot"><span>${esc(COMPANY_SHORT)} · ${esc(COMPANY_SUB)}</span><span class="c"></span><span>${tx("generated", hl)}: ${today()}</span></div>`;
    el.prepend(styleEl.cloneNode(true));
    host.appendChild(el);
    const body = el.querySelector(".body");
    const p = { el, body, first };
    pages.push(p);
    return p;
  };
  return { pages, newPage };
}
const overflow = (p) => p.body.scrollHeight > p.body.clientHeight + 1;

// Puts a table on the pages: `blocks` = tbody strings (one per day, never split), `foot` = totals row(s) html.
function addTable(book, { sectionTitle, kpis, thead, blocks, foot }) {
  let page = book.newPage(true);
  if (kpis) page.body.insertAdjacentHTML("beforeend", kpis);
  if (sectionTitle) page.body.insertAdjacentHTML("beforeend", `<p class="sec">${sectionTitle}</p>`);
  const mk = () => { const t = document.createElement("table"); t.innerHTML = `<thead>${thead}</thead>`; page.body.appendChild(t); return t; };
  let table = mk();
  blocks.forEach((b) => {
    table.insertAdjacentHTML("beforeend", b);
    if (overflow(page) && table.tBodies.length > 1) {
      table.removeChild(table.lastChild);
      page = book.newPage(false);
      table = mk();
      table.insertAdjacentHTML("beforeend", b);
    }
  });
  if (foot) {
    table.insertAdjacentHTML("beforeend", `<tfoot>${foot}</tfoot>`);
    if (overflow(page) && table.tBodies.length > 1) {   // totals row alone on a new page is ugly -> move the last day with it
      const last = table.tBodies[table.tBodies.length - 1];
      const keep = last.outerHTML;
      table.removeChild(table.tFoot);
      last.remove();
      page = book.newPage(false);
      table = mk();
      table.insertAdjacentHTML("beforeend", keep);
      table.insertAdjacentHTML("beforeend", `<tfoot>${foot}</tfoot>`);
    }
  }
  return page;
}
function addSignatures(book, page, hl) {
  const html = `<div class="sign"><div>${tx("prepared", hl)}</div><div>${tx("confirmed", hl)}</div><div>${tx("date", hl)}</div></div>`;
  page.body.insertAdjacentHTML("beforeend", html);
  if (overflow(page)) { page.body.lastChild.remove(); const p2 = book.newPage(false); p2.body.insertAdjacentHTML("beforeend", html); }
}

// ---------- one production stage ----------
function stageReport(book, st, list, { hl, repeatDate, summary, tr, periodText }) {
  const hasWeight = list.some((e) => e.lines.some((ln) => hasVal(ln.weight)));
  const cols = [];   // indexes of `layout` that are printed
  st.layout.forEach((it, i) => {
    if (it.t === "blank") return;
    if (st.key === "coat" && it.t === "signer" && !list.some((e) => e.signer)) return;   // the coating sheet has a signer column (hidden there) - printed only when somebody signed
    if (st.key === "blow" && it.k === "weight" && !hasWeight) return;
    cols.push(i);
  });
  const grpOf = (i) => st.groups.find((g) => i >= g.from && i <= g.to);

  // heading: group row + column row (cells outside a group span both rows)
  let r1 = "", r2 = "";
  const done = new Set();
  cols.forEach((i) => {
    const g = grpOf(i), it = st.layout[i];
    if (!g) { r1 += `<th rowspan="2">${headTxt(it, hl)}</th>`; return; }
    if (!done.has(g)) { done.add(g); r1 += `<th class="g" colspan="${cols.filter((c) => grpOf(c) === g).length}">${headTxt(g, hl)}</th>`; }
    r2 += `<th class="s">${headTxt(it, hl)}</th>`;
  });
  const thead = `<tr>${r1}</tr><tr>${r2}</tr>`;

  const lineKind = (it) => (it.k === "waste" || it.k === "note" ? "note" : st.lines.find((f) => f.k === it.k)?.kind);
  const isNumLine = (it) => it.t === "line" && lineKind(it) === "num";
  const isNumMat = (it) => it.t === "mat" && !st.mats.find((m) => m.k === it.k)?.text;
  const wrapCol = (it) => it.t === "line" && ["customer", "waste", "note"].includes(it.k);

  const blocks = list.map((e, di) => {
    // coating: glue / cross-linker / mesh sit on the row they were recorded on (e.mats._rows) - same as the Excel sheet
    const matRows = st.key === "coat" && Array.isArray(e.mats?._rows) && e.mats._rows.length ? e.mats._rows : null;
    const n = Math.max(e.lines.length, matRows ? Math.max(...matRows.map((x) => x.i)) + 1 : 0, 1);
    let out = `<tbody class="${di % 2 ? "d1" : ""}">`;
    for (let j = 0; j < n; j++) {
      const ln = e.lines[j] || {};
      out += "<tr>";
      cols.forEach((i) => {
        const it = st.layout[i];
        if (it.t === "date") {
          if (repeatDate) out += `<td class="dt">${esc(e.date)}<span class="sub">${esc(wk(e.date, hl))}</span></td>`;
          else if (j === 0) out += `<td class="dt" rowspan="${n}">${esc(e.date)}<span class="sub">${esc(wk(e.date, hl))}</span></td>`;
        } else if (it.t === "mat") {
          if (matRows) { const v = matRows.find((x) => x.i === j)?.[it.k]; out += `<td class="mat n">${hasVal(v) ? (isNumMat(it) ? fmtN(num(v)) : esc(v)) : ""}</td>`; }
          else if (j === 0) { const v = e.mats[it.k]; out += `<td class="mat n" rowspan="${n}">${hasVal(v) ? (isNumMat(it) ? fmtN(num(v)) : esc(v)) : ""}</td>`; }
        } else if (it.t === "signer") {
          if (j === 0) out += `<td rowspan="${n}">${esc(e.signer || "")}</td>`;
        } else if (it.t === "line") {
          const raw = ln[it.k];
          const v = hasVal(raw) ? (isNumLine(it) && typeof raw === "number" ? fmtN(raw) : esc(tr(lineKind(it), raw))) : "";
          out += `<td class="${isNumLine(it) ? "n" : wrapCol(it) ? "l" : ""}" ${wrapCol(it) ? "" : 'style="white-space:nowrap"'}>${v}</td>`;
        }
      });
      out += "</tr>";
    }
    return out + "</tbody>";
  });
  // totals row: sums of every numeric column
  const s = summarize(st.key, list);
  let foot = "<tr class=\"tot\">";
  cols.forEach((i, ci) => {
    const it = st.layout[i];
    let v = "";
    if (ci === 0) v = esc(tx("total", hl));
    else if (isNumMat(it)) v = s.mats[it.k] ? fmtN(s.mats[it.k]) : "";
    else if (isNumLine(it)) v = s.nums[it.k] ? fmtN(s.nums[it.k]) : "";
    foot += `<td class="n">${v}</td>`;
  });
  foot += "</tr>";

  // KPI cards (same four numbers the page shows)
  const KL = { p_days: "days", p_rolls: "rolls", p_outMeters: "outMeters", p_matKg: "matKg", p_rawMeters: "rawMeters", p_tubes: "tubes" };
  const kpis = `<div class="kpis">${st.stats.map(([lab, get]) => `<div class="kpi"><small>${tx(KL[lab], hl)}</small><b>${fmtN(get(s))}</b></div>`).join("")}</div>`;

  const last = addTable(book, { kpis, thead, blocks, foot });
  addSignatures(book, last, hl);
}

// ---------- daily summary (like the Excel summary sheet) ----------
function summaryReport(book, picked, order, hl) {
  const days = [...new Set(picked.map((e) => e.date))].sort();
  const cols = [];
  order.forEach((k) => STAGES[k].sumCols.forEach(([lab, get]) => cols.push({ k, lab, get })));
  const KL = { p_rolls: "rolls", p_outMeters: "outMeters", p_matKg: "matKg", p_rawMeters: "rawMeters", p_tubes: "tubes" };
  const r1 = `<th rowspan="2">${tx("date", hl)}</th>` + order.map((k) => `<th class="g" colspan="${STAGES[k].sumCols.length}">${two(TITLE[k][0].replace("表", ""), STAGES[k].en, hl)}</th>`).join("");
  const r2 = cols.map((c) => `<th class="s">${tx(KL[c.lab], hl)}</th>`).join("");
  const val = (c, d) => { const es = picked.filter((e) => e.stage === c.k && e.date === d); return es.length ? c.get(summarize(c.k, es)) : 0; };
  const blocks = days.map((d, i) => `<tbody class="${i % 2 ? "d1" : ""}"><tr><td class="dt">${esc(d)}<span class="sub">${esc(wk(d, hl))}</span></td>${cols.map((c) => `<td class="n">${val(c, d) ? fmtN(val(c, d)) : ""}</td>`).join("")}</tr></tbody>`);
  const foot = `<tr class="tot"><td>${tx("total", hl)}</td>${cols.map((c) => `<td class="n">${fmtN(days.reduce((s, d) => s + val(c, d), 0))}</td>`).join("")}</tr>`;
  addTable(book, { sectionTitle: tx("summary", hl), thead: `<tr>${r1}</tr><tr>${r2}</tr>`, blocks, foot });
}

const waitImages = (root) => Promise.all([...root.querySelectorAll("img")].map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = r; }))));

// opts: { entries, stages, from, to, repeatDate, summary, headerLang: "zh" | "en" | "both", customers }
export async function exportProductionPdf({ entries, stages, from, to, repeatDate = false, summary = false, headerLang = "en", customers = [] }) {
  const hl = headerLang;
  const picked = pickEntries(entries, { stages, from, to });
  const order = STAGE_KEYS.filter((k) => stages.includes(k));
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${PW}px;background:#fff`;
  document.body.appendChild(host);
  try {
    const periodText = !from && !to ? tx("allDates", hl) : from && from === to ? from : `${from || "…"}  →  ${to || "…"}`;
    const groups = [];   // [{ book, pages }]
    order.forEach((k) => {
      const st = STAGES[k];
      const list = picked.filter((e) => e.stage === k);
      if (!list.length) return;
      const rows = list.reduce((s, e) => s + Math.max(e.lines.length, 1), 0);
      const t = TITLE[k];
      const title = hl === "en" ? t[1] : hl === "both" ? `${t[0]} · ${t[1]}` : t[0];
      const meta = `${tx("period", hl)}: <b>${periodText}</b> &nbsp;·&nbsp; ${tx("days", hl)}: <b>${new Set(list.map((e) => e.date)).size}</b> &nbsp;·&nbsp; ${tx("rows", hl)}: <b>${rows}</b>`;
      const book = makeBook(host, TONE[k], hl, title, meta);
      stageReport(book, st, list, { hl, repeatDate, summary, tr: makeTranslator(hl, customers, k), periodText });
      groups.push(book);
    });
    if (summary && picked.length) {
      const book = makeBook(host, TONE[order[0]], hl, tx("report", hl), `${tx("period", hl)}: <b>${periodText}</b>`);
      summaryReport(book, picked, order, hl);
      groups.push(book);
    }
    const all = groups.flatMap((g) => g.pages);
    all.forEach((p, i) => { p.el.querySelector(".foot .c").textContent = hl === "en" ? `Page ${i + 1} of ${all.length}` : hl === "both" ? `第 ${i + 1} 页 / Page ${i + 1} of ${all.length}` : `第 ${i + 1} 页 / 共 ${all.length} 页`; });
    await document.fonts?.ready;
    await waitImages(host);

    const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape", compress: true });
    const w = pdf.internal.pageSize.getWidth(), h = pdf.internal.pageSize.getHeight();
    for (let i = 0; i < all.length; i++) {
      const canvas = await html2canvas(all[i].el, { scale: 2, backgroundColor: "#ffffff", useCORS: true, width: PW, height: PH, windowWidth: PW });
      if (i) pdf.addPage("a4", "landscape");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.93), "JPEG", 0, 0, w, h, undefined, "FAST");
    }
    pdf.setProperties({ title: `${COMPANY_SHORT} - Production`, author: COMPANY_SHORT });
    pdf.save(exportFileName({ stages, from, to }).replace(/\.xlsx$/, ".pdf"));
  } finally {
    host.remove();
  }
}