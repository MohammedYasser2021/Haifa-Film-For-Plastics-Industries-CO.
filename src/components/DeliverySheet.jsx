import React from "react";
import { SUPPLIER, totals, itemSqm, itemTotal, plain, money, dateText, curText, colSpans, SPEC_COLS, specText, exportNotes, isAdhesive } from "../lib/utils";

// Pixel layout copied from the original Excel (column widths / row heights in pt * 1.333)
const W = [88, 72, 72, 82, 93, 80, 80, 100, 86, 140];
// Adhesive Film sheet: one more column (Gross + Net weight instead of Total SQM), same total width
const WA = [80, 64, 64, 76, 82, 72, 74, 76, 76, 90, 139];
export const SHEET_WIDTH = W.reduce((a, b) => a + b);
const cell = "border border-black px-1 align-middle text-center";

// a price like 0.146 must not be printed as 0.15
const unitPrice = (v) => Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

// lang: the values (colour, viscosity, currency, date, buyer) follow it; buyer = the name to print (Chinese name when the language is Chinese)
export default function DeliverySheet({ delivery: d, exporting = false, lang = "en", buyer }) {
  const T = totals(d), cur = curText(d.currency, lang);
  const adh = isAdhesive(d), cols = adh ? WA : W, L = cols.length, left = adh ? 7 : 6, right = adh ? 4 : 4;
  const spans = Object.fromEntries(SPEC_COLS.map((k) => [k, colSpans(d.items, k)]));
  const px = (pt) => ({ height: pt * 1.333 });
  return (
    <>
    {exporting && <style>{".exp td{padding-top:0 !important;padding-bottom:9px !important;line-height:1.15 !important}"}</style>}
    <table className={exporting ? "exp" : ""} style={{ width: cols.reduce((a, b) => a + b), borderCollapse: "collapse", tableLayout: "fixed", fontFamily: '"Microsoft YaHei","微软雅黑","Noto Sans SC",sans-serif', background: "#fff", color: "#000" }}>
      <colgroup>{cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
      <tbody>
        {[["Supplier (卖家)", SUPPLIER], ["Buyer (买家)", buyer || d.buyer], ["Order No. (订单号)", d.orderNo]].map(([l, v]) => (
          <tr key={l} style={px(25)} className="text-[16px]">
            <td colSpan={left} className={`${cell} !text-right pr-2`}>{l}</td>
            <td colSpan={right} className={cell}>{v}</td>
          </tr>
        ))}
        <tr style={px(25)} className="text-[14.7px] font-bold" >
          <td colSpan={left} className={cell} style={{ background: "#FFFF00" }}>Delivery Date（发货日期）</td>
          <td colSpan={right} className={cell} style={{ background: "#FFFF00" }}>{dateText(d.date, lang === "ar" ? "en" : lang)}</td>
        </tr>
        <tr style={px(49.5)} className="text-[13.3px] font-bold">
          {(adh
            ? ["Color\n(颜色)", "Logo\n(印刷)", "Viscosity\n(粘度)", "Thickness\n(厚度/MM)", "Width\n(宽度/M)", "M/Roll\n(米数/M)", "Quantity\n(数量/Roll)", "Gross Weight\n(毛重/KG)", "Net Weight\n(净重/KG)", "Unit Price\n/kg\n(单价)", "Total\n(总价)"]
            : ["Color\n(颜色)", "Logo\n(印刷)", "Viscosity\n(粘度)", "Thickness\n(厚度/MM)", "Width\n(宽度/M)", "M/Roll\n(米数/M)", "Quantity\n(数量/Roll)", "Total SQM\n(总平方数/M2)", "Unit Price\n/sqm\n(单价)", "Total\n(总价)"]).map((h) => (
            <td key={h} className={cell} style={{ whiteSpace: "pre-line" }}>{h}</td>
          ))}
        </tr>
        {d.items.map((it, idx) => (
          <tr key={it.id} style={px(23)} className="text-[13.3px]">
            {SPEC_COLS.map((k) => spans[k][idx] > 0 && <td key={k} rowSpan={spans[k][idx]} className={cell}>{specText(it, k, lang)}</td>)}
            <td className={cell}>{plain(it.width || 0)}</td>
            <td className={cell}>{plain(it.length || 0)}</td>
            <td className={cell}>{plain(it.qty || 0)}</td>
            {adh ? <><td className={cell}>{plain(it.gw || 0)}</td><td className={cell}>{plain(it.nw || 0)}</td></> : <td className={cell}>{plain(itemSqm(it))}</td>}
            <td className={cell}>{unitPrice(it.price)} {cur}</td>
            <td className={cell}>{money(itemTotal(it))} {cur}</td>
          </tr>
        ))}
        <tr style={{ ...px(23), background: "#BFBFBF", color: "#C00000" }} className="text-[13.3px] font-bold">
          <td className={cell}>Total</td><td className={cell} />
          <td colSpan={4} className={cell} />
          <td className={cell}>{plain(T.qty)}</td>
          {adh ? <><td className={cell}>{T.gw.toFixed(1)}</td><td className={cell}>{T.nw.toFixed(1)}</td></> : <td className={cell}>{T.sqm.toFixed(1)}</td>}
          <td className={cell} />
          <td className={cell}>{money(T.total, 3)} {cur}</td>
        </tr>
        <tr style={px(33)} className="text-[14.7px]">
          <td className={cell} style={{ whiteSpace: "pre-line" }}>{"Notes\n备注"}</td>
          {/* notes are internal: shown on screen, left empty in the PDF */}
          <td colSpan={L - 1} className={`${cell} !text-left whitespace-pre-wrap`}>{exporting ? "" : exportNotes(d)}</td>
        </tr>
        <tr style={px(42)} className="text-[14.7px]">
          <td colSpan={L} className={cell} style={{ whiteSpace: "pre-line" }}>{"收货人签字\nReceiver sign:"}{d.receiver ? `  ${d.receiver}` : ""}</td>
        </tr>
      </tbody>
    </table>
    </>
  );
}
