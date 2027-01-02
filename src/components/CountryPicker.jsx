import React, { useState } from "react";
import { input } from "../lib/quote";

// ISO code + dialling code
const DIAL = Object.fromEntries("EG20 SA966 AE971 KW965 QA974 BH973 OM968 JO962 LB961 IQ964 SY963 PS970 YE967 LY218 SD249 TN216 DZ213 MA212 MR222 SO252 DJ253 KM269 TR90 IR98 IL972 CY357 CN86 HK852 MO853 TW886 JP81 KR82 KP850 MN976 IN91 PK92 BD880 LK94 NP977 BT975 MV960 AF93 MM95 TH66 VN84 LA856 KH855 MY60 SG65 ID62 PH63 BN673 TL670 KZ7 UZ998 TM993 KG996 TJ992 AZ994 AM374 GE995 RU7 UA380 BY375 MD373 PL48 CZ420 SK421 HU36 RO40 BG359 GR30 AL355 MK389 RS381 ME382 BA387 HR385 SI386 XK383 IT39 SM378 VA39 MT356 ES34 PT351 AD376 GI350 FR33 MC377 BE32 NL31 LU352 DE49 AT43 CH41 LI423 GB44 IE353 IS354 NO47 SE46 DK45 FI358 EE372 LV371 LT370 FO298 GL299 US1 CA1 MX52 GT502 BZ501 SV503 HN504 NI505 CR506 PA507 CU53 DO1 HT509 JM1 TT1 BS1 BB1 AG1 DM1 GD1 KN1 LC1 VC1 PR1 CO57 VE58 GY592 SR597 EC593 PE51 BR55 BO591 PY595 CL56 AR54 UY598 NG234 GH233 CI225 SN221 ML223 BF226 NE227 TD235 CM237 CF236 GQ240 GA241 CG242 CD243 AO244 GW245 GN224 SL232 LR231 TG228 BJ229 GM220 CV238 ST239 ET251 ER291 SS211 KE254 UG256 RW250 BI257 TZ255 MZ258 MW265 ZM260 ZW263 BW267 NA264 ZA27 LS266 SZ268 MG261 MU230 SC248 AU61 NZ64 PG675 FJ679 SB677 VU678 NC687 PF689 WS685 TO676 KI686 TV688 NR674 FM691 MH692 PW680".split(" ").map((s) => [s.slice(0, 2), s.slice(2)]));
export const dialOf = (c) => DIAL[c] || "";
export const countryName = (c, lang = "en") => (c ? new Intl.DisplayNames([lang], { type: "region" }).of(c) : "");
export const Flag = ({ code }) => (code ? <img src={`https://flagcdn.com/w40/${code.toLowerCase()}.png`} alt="" loading="lazy" className="h-4 w-6 shrink-0 rounded-sm object-cover ring-1 ring-black/10" /> : null);

export default function CountryPicker({ value, onChange, lang }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const list = Object.keys(DIAL).map((c) => ({ c, name: countryName(c, lang) })).filter((r) => `${r.name} ${r.c} +${DIAL[r.c]}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="relative font-normal" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" onClick={() => { setOpen(!open); setQ(""); }} className={`${input} flex items-center gap-2 text-start`}><Flag code={value} /><span className="truncate">{countryName(value, lang) || "—"}</span></button>
      {open && (
        <div className="absolute z-30 mt-1 w-72 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <input autoFocus className={input} placeholder={lang === "zh" ? "搜索国家" : lang === "ar" ? "ابحث عن دولة" : "Search country"} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mt-1 max-h-64 overflow-y-auto">
            {list.map((r) => <button type="button" key={r.c} onClick={() => { onChange(r.c); setOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-sm text-slate-800 hover:bg-sky-50"><Flag code={r.c} /><span className="flex-1">{r.name}</span><span className="text-slate-400" dir="ltr">+{DIAL[r.c]}</span></button>)}
          </div>
        </div>
      )}
    </div>
  );
}
