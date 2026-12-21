import { num, itemSqm, optText, logoBase, logoBrand, localISO, deliveryCode, isAdhesive, totals } from "./utils";
import { invoiceOf, colorLogo } from "./missing";

// The Excel file that goes with the WhatsApp message: one line per DELIVERY, what is already known in grey,
// what is MISSING in yellow (with a drop-down where the answer is a choice), so the person only fills the yellow cells and sends the file back.
//   who = "fu"    -> Mr. Fu, Chinese headers and Chinese choices
//   who = "price" -> Ms. Siham, English headers, the unit price + the currency
const YELLOW = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2A8" } };
const HEAD = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
const thin = { style: "thin", color: { argb: "FFBFBFBF" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

const need = (e, f) => e.missing.some((m) => m.field === f);
const list = (a) => ({ type: "list", allowBlank: true, formulae: [`"${a.join(",")}"`], showErrorMessage: false });   // the drop-down helps, but typing in English is accepted too

const FU_COLS = [["ID", 11], ["发货单号", 12], ["发货日期 (Delivery date)", 16], ["客户", 22], ["订单号", 24], ["卷数", 8], ["总平方米 (Total SQM) / 净重kg", 16], ["颜色", 11], ["有印刷/无印刷", 14], ["印刷品牌名", 20], ["粘度", 11], ["厚度 (C)", 12]];
const PRICE_COLS = [["ID", 11], ["Delivery", 12], ["Delivery date", 16], ["Customer", 22], ["Order No.", 24], ["Rolls", 8], ["Thickness", 12], ["Color", 14], ["Logo", 20], ["Total SQM / Net kg", 14], ["Unit price", 18], ["Currency", 11]];
const CURRENCIES = ["EGP", "USD", "CNY", "EUR", "GBP", "SAR", "AED"];

// thickness in C:  35 mic = 3.5C,  70 mic = 7C
const inC = (i) => (num(i.thickness) > 0 ? `${Math.round(num(i.thickness) * 10) / 100}C` : "");

// the known value of a field over all the rows of a delivery (one value, or "a / b" when the rows differ)
const known = (d, get) => [...new Set(d.items.map(get).filter((v) => v !== "" && v != null))].join(" / ");

export async function buildMissingWorkbook(entries, who) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const price = who === "price";
  const ws = wb.addWorksheet(price ? "Unit prices" : "补充信息", { views: [{ state: "frozen", ySplit: 1 }], properties: { defaultRowHeight: 20 } });
  const cols = price ? PRICE_COLS : FU_COLS;
  ws.columns = cols.map(([header, width]) => ({ header, width }));
  const head = ws.getRow(1);
  head.height = 32;
  head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = HEAD; c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; c.border = border; });

  // ONE line per DELIVERY (the price / the details are for the whole delivery, not for each roll size)
  for (const e of entries) {
    const d = e.delivery, inv = e.invoice || invoiceOf(d);
    const rolls = d.items.reduce((s, i) => s + num(i.qty), 0) || "";
    const sqm = isAdhesive(d) ? `${Math.round(totals(d).nw * 10) / 10} kg` : Math.round(d.items.reduce((s, i) => s + itemSqm(i), 0));   // Adhesive Film is measured (and priced) in net kg
    const base = [deliveryCode(d), inv, d.date ? new Date(`${d.date}T00:00:00Z`) : "", d.buyer || "", d.orderNo || "", rolls, sqm];   // the delivery date is a real Excel date
    let vals, yellow, lists = {};
    if (price) {
      vals = [...base.slice(0, 6), known(d, inC), colorLogo(d).color, colorLogo(d).logo, base[6], known(d, (i) => (num(i.price) > 0 ? num(i.price) : "")), ""];
      yellow = { 11: true, 12: true };
      lists = { 12: list(CURRENCIES) };
    } else {
      const m = (f) => need(e, f);
      vals = [...base,
        m("color") ? "" : known(d, (i) => optText(i.color, "zh")),
        m("logo") ? "" : known(d, (i) => optText(logoBase(i.logo), "zh")),
        m("brand") || m("logo") ? "" : known(d, (i) => logoBrand(i.logo)),   // empty for No Logo
        m("viscosity") ? "" : known(d, (i) => optText(i.viscosity, "zh")),
        m("thickness") ? "" : known(d, inC)];
      yellow = { 5: m("order"), 8: m("color"), 9: m("logo"), 10: m("brand") || m("logo"), 11: m("viscosity"), 12: m("thickness") };
      lists = { 8: list(["透明", "乳白", "黑白", "蓝"]), 9: list(["有印刷", "无印刷"]), 11: list(["低粘", "中粘", "高粘", "超高粘", "特高粘"]) };
    }
    const row = ws.addRow(vals);
    row.eachCell({ includeEmpty: true }, (c, col) => {
      c.border = border; c.alignment = { vertical: "middle", horizontal: col >= 6 || col === 3 ? "center" : "left" };
      if (col === 3) c.numFmt = "yyyy-mm-dd";
      if (col === 1) c.font = { bold: true, name: "Consolas", color: { argb: "FF1F4E79" } };
      if (yellow[col]) { c.fill = YELLOW; c.font = { bold: true }; if (lists[col]) c.dataValidation = lists[col]; }
      else if (col !== 1) c.font = { color: { argb: "FF595959" } };
    });
  }
  // the brand column is only shown when some delivery really needs a brand answer
  if (!price) ws.getColumn(10).hidden = !entries.some((e) => need(e, "brand") || need(e, "logo"));
  return wb;
}

export async function downloadMissingExcel(entries, who) {
  const wb = await buildMissingWorkbook(entries, who);
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = `Missing-info-${who === "price" ? "Siham" : "Fu"}-${localISO()}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
