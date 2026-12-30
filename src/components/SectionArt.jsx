import React from "react";
import { gearPath } from "./Gear";

const BLUE = "#1e88d0", SKY = "#7cc4ee", GOLD = "#f2b01e", NAVY = "#0f2547", MID = "#1b3a66", LIGHT = "#234a82", GREEN = "#4ade80", PINK = "#f472b6", WHITE = "#e2e8f0";

// a spinning roll / cylinder: disc + spokes so the rotation is visible
function Spool({ cx, cy, r, c = WHITE, cls = "roll-spin", core = NAVY, d = 0 }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={c} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#000" strokeOpacity=".15" strokeWidth="3" />
      <g className={cls} style={{ transformOrigin: `${cx}px ${cy}px`, animationDelay: `${d}s` }}>
        {[0, 60, 120].map((a) => <rect key={a} x={cx - r * 0.82} y={cy - 1.6} width={r * 1.64} height="3.2" rx="1.6" fill={core} opacity=".55" transform={`rotate(${a} ${cx} ${cy})`} />)}
        <circle cx={cx} cy={cy} r={Math.max(r * 0.26, 3)} fill={core} />
      </g>
    </g>
  );
}
const Web = ({ x1, x2, y, c = SKY }) => (
  <g>
    <line x1={x1} y1={y} x2={x2} y2={y} stroke={c} strokeOpacity=".45" strokeWidth="9" strokeLinecap="round" />
    <line className="web-flow" x1={x1} y1={y} x2={x2} y2={y} stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeDasharray="10 8" />
  </g>
);
const Floor = ({ y = 160 }) => <g><rect x="0" y={y} width="320" height={180 - y} fill={NAVY} /><rect x="0" y={y} width="320" height="3" fill={GOLD} opacity=".85" /></g>;
const Svg = ({ children, className = "", label }) => <svg viewBox="0 0 320 180" className={className} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">{children}</svg>;

/* ===================== production stages ===================== */
export function BlowArt({ className }) {
  return (
    <Svg className={className} label="Film blowing">
      <Floor />
      {/* extruder + hopper with falling pellets */}
      <rect x="14" y="104" width="120" height="30" rx="6" fill={BLUE} />
      {[28, 52, 76, 100].map((x) => <rect key={x} x={x} y="104" width="8" height="30" fill={GOLD} />)}
      <rect x="6" y="98" width="26" height="42" rx="5" fill={LIGHT} />
      <path d="M44 46 H92 L80 104 H56Z" fill={GOLD} /><path d="M44 46 H92" stroke="#fff" strokeOpacity=".5" strokeWidth="3" />
      {[[56, 0], [66, .4], [76, .8], [62, 1.2]].map(([x, d], i) => <circle key={i} className="drop" style={{ animationDelay: `${d}s` }} cx={x} cy="40" r="3" fill="#fff" />)}
      <circle className="blink" cx="118" cy="119" r="3.5" fill={GREEN} />
      <path d="M134 119 H176 V138" stroke={MID} strokeWidth="10" fill="none" />
      {/* tower */}
      <rect x="150" y="14" width="6" height="146" fill={LIGHT} /><rect x="224" y="14" width="6" height="146" fill={LIGHT} />
      <rect x="168" y="136" width="44" height="16" rx="3" fill={GOLD} />
      <path className="bubble" d="M172 136 C152 112 156 76 174 52 H206 C224 76 228 112 208 136Z" fill={SKY} fillOpacity=".35" stroke="#fff" strokeOpacity=".6" />
      <ellipse className="glow" cx="190" cy="126" rx="30" ry="5" fill="none" stroke={GOLD} strokeWidth="3.5" />
      <path d="M174 52 L162 36 M206 52 L218 36" stroke="#fff" strokeOpacity=".6" strokeWidth="3" />
      <rect x="176" y="22" width="28" height="14" rx="3" fill={WHITE} opacity=".9" />
      <line className="film-up" x1="190" y1="22" x2="190" y2="8" stroke="#fff" strokeWidth="2" strokeDasharray="5 6" />
      {/* wind-up roll */}
      <path d="M190 8 H270 V100" fill="none" stroke={SKY} strokeOpacity=".55" strokeWidth="3" />
      <path className="web-flow" d="M190 8 H270 V100" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" strokeDasharray="8 8" />
      <Spool cx={270} cy={124} r={26} c={WHITE} />
      <rect x="236" y="150" width="68" height="10" rx="3" fill={MID} />
    </Svg>
  );
}

export function PrintArt({ className }) {
  const units = [[84, BLUE], [160, GOLD], [236, PINK]];
  return (
    <Svg className={className} label="Printing press">
      <Floor />
      <rect x="20" y="44" width="280" height="8" rx="4" fill={MID} />
      {units.map(([x, c], i) => (
        <g key={x}>
          <rect x={x - 30} y="52" width="60" height="68" rx="8" fill={LIGHT} stroke="#fff" strokeOpacity=".15" />
          <path d={`M${x - 14} 32 H${x + 14} L${x + 8} 52 H${x - 8}Z`} fill={c} />
          <Spool cx={x} cy={84} r={22} c={c} d={i * 0.2} />
          {[0, 0.5].map((d) => <circle key={d} className="drop" style={{ animationDelay: `${d + i * 0.25}s` }} cx={x} cy="104" r="3" fill={c} />)}
          <circle className="blink" style={{ animationDelay: `${i * .5}s` }} cx={x + 22} cy="62" r="3" fill={GREEN} />
        </g>
      ))}
      {/* web + printed marks */}
      <rect x="0" y="130" width="320" height="16" fill="#000" opacity=".18" />
      <Web x1={6} x2={314} y={138} />
      <clipPath id="pr-clip"><rect x="0" y="126" width="320" height="24" /></clipPath>
      <g clipPath="url(#pr-clip)"><g className="web-move">
        {Array.from({ length: 9 }).map((_, i) => <g key={i} transform={`translate(${i * 60 + 12} 132)`}><rect width="10" height="12" rx="2" fill={BLUE} /><rect x="14" width="10" height="12" rx="2" fill={GOLD} /><rect x="28" width="10" height="12" rx="2" fill={PINK} /></g>)}
      </g></g>
      <Spool cx={24} cy={138} r={12} c={WHITE} cls="roll-spin-rev" />
      <Spool cx={298} cy={138} r={12} c={WHITE} />
    </Svg>
  );
}

export function CoatArt({ className }) {
  return (
    <Svg className={className} label="Coating line">
      <Floor />
      {/* unwind roll */}
      <rect x="12" y="150" width="80" height="10" rx="3" fill={MID} />
      <Spool cx={52} cy={108} r={38} c={WHITE} />
      <circle cx="52" cy="108" r="38" fill="none" stroke={SKY} strokeOpacity=".5" strokeWidth="2" strokeDasharray="4 5" />
      {/* web */}
      <Web x1={90} x2={262} y={104} />
      {/* glue head */}
      <path d="M104 40 H144 L136 68 H112Z" fill={GOLD} /><path d="M104 40 H144" stroke="#fff" strokeOpacity=".55" strokeWidth="3" />
      {[[118, 0], [128, .5], [124, 1]].map(([x, d], i) => <circle key={i} className="drop" style={{ animationDelay: `${d}s`, animationDuration: "1.4s" }} cx={x} cy="66" r="3" fill="#ffe08a" />)}
      <Spool cx={124} cy={92} r={14} c={GOLD} />
      {/* drying oven */}
      <rect x="160" y="52" width="84" height="76" rx="10" fill={LIGHT} stroke="#fff" strokeOpacity=".2" />
      <rect x="168" y="60" width="68" height="60" rx="6" fill={NAVY} opacity=".7" />
      <rect x="168" y="100" width="68" height="8" fill="#ff8a3d" opacity=".22" />
      {[178, 198, 218].map((x, i) => <path key={x} className="heat" style={{ animationDelay: `${i * .45}s` }} d={`M${x} 98 q5 -8 0 -16 t0 -16`} stroke="#ff8a3d" strokeWidth="3" fill="none" strokeLinecap="round" />)}
      <rect x="222" y="38" width="12" height="14" fill={MID} />
      <circle className="smoke" style={{ animationDelay: "0s" }} cx="228" cy="34" r="6" fill="#cbd5e1" opacity=".6" />
      <circle className="smoke" style={{ animationDelay: "2s" }} cx="228" cy="34" r="6" fill="#cbd5e1" opacity=".6" />
      <circle className="blink" cx="168" cy="48" r="3.5" fill={GREEN} />
      {/* rewind roll */}
      <rect x="244" y="150" width="68" height="10" rx="3" fill={MID} />
      <Spool cx={278} cy={118} r={28} c={SKY} cls="roll-spin" />
    </Svg>
  );
}

/* ===================== other sections ===================== */
export function DeliveryArt({ className }) {
  return (
    <Svg className={className} label="Delivery truck">
      <rect x="0" y="150" width="320" height="30" fill={NAVY} />
      <clipPath id="rd-clip"><rect x="0" y="160" width="320" height="6" /></clipPath>
      <g clipPath="url(#rd-clip)"><g className="road-move">{Array.from({ length: 12 }).map((_, i) => <rect key={i} x={i * 48} y="162" width="26" height="3" rx="1.5" fill={GOLD} />)}</g></g>
      {[0, .3, .6].map((d, i) => <line key={i} className="speed" style={{ animationDelay: `${d}s` }} x1="60" y1={80 + i * 18} x2="84" y2={80 + i * 18} stroke="#fff" strokeWidth="3" strokeLinecap="round" />)}
      <g className="bob">
        <rect x="92" y="48" width="132" height="86" rx="8" fill={BLUE} />
        <rect x="92" y="108" width="132" height="26" rx="6" fill="#000" opacity=".16" />
        {[[104, 62, GOLD], [136, 62, WHITE], [168, 62, GOLD], [120, 90, WHITE], [154, 90, GOLD]].map(([x, y, c], i) => <g key={i}><rect x={x} y={y} width="28" height="24" rx="4" fill={c} /><ellipse cx={x + 3} cy={y + 12} rx="4" ry="9" fill={NAVY} opacity=".5" /></g>)}
        <path d="M224 76 H262 L284 104 V134 H224Z" fill={GOLD} />
        <path d="M232 84 H258 L272 102 H232Z" fill={NAVY} opacity=".75" />
        <rect x="276" y="116" width="8" height="6" rx="2" fill="#fff" />
        <path d="M284 119 L318 108 V130Z" fill="#fff" opacity=".1" />
      </g>
      {[[128], [252]].map(([x]) => <g key={x}><circle cx={x} cy="140" r="15" fill={NAVY} stroke="#fff" strokeOpacity=".4" strokeWidth="2" /><g className="roll-spin" style={{ transformOrigin: `${x}px 140px`, animationDuration: ".7s" }}>{[0, 90].map((a) => <rect key={a} x={x - 12} y="138.5" width="24" height="3" fill={WHITE} transform={`rotate(${a} ${x} 140)`} />)}<circle cx={x} cy="140" r="4" fill={GOLD} /></g></g>)}
    </Svg>
  );
}

export function MissingArt({ className }) {
  // a checklist: some lines are complete (green tick), some still lack information (gold "?" that blinks); a magnifier sweeps over the list
  // and a scan line moves down it.  Deliberately NOT the delivery truck.
  const rows = [[44, true], [70, false], [96, true], [122, false]];
  return (
    <Svg className={className} label="Missing information">
      <rect x="84" y="12" width="152" height="152" rx="10" fill="#fff" />
      <rect x="84" y="12" width="152" height="20" rx="10" fill={BLUE} /><rect x="84" y="24" width="152" height="8" fill={BLUE} />
      <rect x="98" y="18" width="52" height="7" rx="3.5" fill="#fff" opacity=".85" />
      <circle className="glow" cx="222" cy="22" r="4" fill={GOLD} />
      {rows.map(([y, ok], i) => (
        <g key={y}>
          {ok ? <><circle cx="106" cy={y + 8} r="9" fill={GREEN} /><path d={`M101 ${y + 8} L105 ${y + 12} L112 ${y + 4}`} stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" /></>
            : <><circle className="blink" style={{ animationDelay: `${i * .35}s` }} cx="106" cy={y + 8} r="9" fill={GOLD} /><text x="106" y={y + 13} textAnchor="middle" fontSize="13" fontWeight="800" fill={NAVY}>?</text></>}
          <rect x="124" y={y + 1} width={i % 2 ? 76 : 96} height="6" rx="3" fill="#cbd5e1" />
          {ok ? <rect x="124" y={y + 11} width="58" height="5" rx="2.5" fill="#e2e8f0" /> : <rect x="124" y={y + 11} width="70" height="5" rx="2.5" fill="none" stroke={GOLD} strokeWidth="1.5" strokeDasharray="4 3" className="web-flow" />}
        </g>
      ))}
      <rect className="scan" x="90" y="40" width="140" height="3" rx="1.5" fill={GREEN} opacity=".55" style={{ animationDuration: "4s" }} />
      <g className="search-sweep">
        <circle cx="0" cy="0" r="19" fill={SKY} fillOpacity=".22" stroke="#fff" strokeWidth="4" />
        <path d="M-9 -9 A13 13 0 0 1 4 -12" stroke="#fff" strokeOpacity=".8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <line x1="14" y1="14" x2="30" y2="30" stroke={GOLD} strokeWidth="7" strokeLinecap="round" />
      </g>
    </Svg>
  );
}

export function ReportsArt({ className }) {
  const bars = [34, 58, 44, 78, 62, 96];
  return (
    <Svg className={className} label="Reports">
      <path d="M30 24 V150 H300" stroke="#fff" strokeOpacity=".35" strokeWidth="2" fill="none" />
      {[50, 80, 110].map((y) => <line key={y} x1="30" y1={y} x2="300" y2={y} stroke="#fff" strokeOpacity=".1" />)}
      {bars.map((h, i) => <rect key={i} className="bar-grow" style={{ animationDelay: `${i * 0.18}s` }} x={46 + i * 42} y={150 - h} width="26" height={h} rx="4" fill={i % 2 ? GOLD : BLUE} />)}
      <polyline className="line-draw" points="59,104 101,82 143,92 185,56 227,70 269,34" fill="none" stroke={GREEN} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {[[59, 104], [101, 82], [143, 92], [185, 56], [227, 70], [269, 34]].map(([x, y], i) => <circle key={i} className="blink" style={{ animationDelay: `${i * .3}s` }} cx={x} cy={y} r="4.5" fill="#fff" />)}
    </Svg>
  );
}

export function SalesArt({ className }) {
  return (
    <Svg className={className} label="Sales sheet">
      <Floor y={164} />
      <g className="bob">
        <path d="M70 18 H190 V150 L176 142 L160 150 L144 142 L128 150 L112 142 L96 150 L82 142 L70 150Z" fill="#fff" />
        <rect x="84" y="32" width="60" height="8" rx="3" fill={BLUE} />
        {[56, 72, 88, 104].map((y, i) => <g key={y}><rect x="84" y={y} width={i % 2 ? 64 : 80} height="5" rx="2.5" fill="#94a3b8" /><rect x="154" y={y} width="22" height="5" rx="2.5" fill={GOLD} /></g>)}
        <rect x="84" y="120" width="92" height="10" rx="3" fill={NAVY} /><rect x="146" y="122" width="26" height="6" rx="2" fill={GOLD} />
      </g>
      {[[226, 128, 0], [256, 138, .5], [240, 112, 1]].map(([x, y, d], i) => (
        <g key={i} className="coin-hop" style={{ animationDelay: `${d}s` }}><g className="coin-flip" style={{ animationDelay: `${d}s` }}>
          <circle cx={x} cy={y} r="14" fill={GOLD} /><circle cx={x} cy={y} r="9.5" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" /><text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={NAVY}>$</text>
        </g></g>
      ))}
      <path className="slide-up" d="M270 78 V40 M256 54 L270 38 L284 54" stroke={GREEN} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function CustomersArt({ className }) {
  const P = ({ x, c, d }) => (
    <g className="bob" style={{ animationDelay: `${d}s` }}><circle cx={x} cy="118" r="13" fill={c} /><path d={`M${x - 24} 158 C${x - 24} 134 ${x + 24} 134 ${x + 24} 158Z`} fill={c} /></g>
  );
  return (
    <Svg className={className} label="Customers">
      <Floor y={158} />
      <rect x="112" y="26" width="96" height="124" rx="6" fill={LIGHT} /><rect x="112" y="26" width="96" height="8" fill={GOLD} />
      {[0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} className="glow" style={{ animationDelay: `${(r + c) * .35}s` }} x={124 + c * 28} y={44 + r * 24} width="18" height="14" rx="2" fill={GOLD} />))}
      <rect x="150" y="124" width="20" height="26" rx="3" fill={NAVY} />
      <P x={50} c={BLUE} d={0} /><P x={270} c={SKY} d={.5} />
      <path d="M72 100 Q110 60 150 60 M248 100 Q210 60 170 60" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeDasharray="4 6" fill="none" className="web-flow" />
      <circle className="pulse-ring" cx="160" cy="16" r="10" fill="none" stroke={GREEN} strokeWidth="2" /><circle cx="160" cy="16" r="4" fill={GREEN} />
    </Svg>
  );
}

export function ImportArt({ className }) {
  return (
    <Svg className={className} label="Import">
      <Floor y={164} />
      <rect x="170" y="22" width="110" height="100" rx="8" fill="#fff" /><rect x="170" y="22" width="110" height="20" rx="8" fill="#16a34a" />
      {[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={178 + c * 34} y={48 + r * 17} width="28" height="11" rx="2" fill={(r + c) % 2 ? "#dcfce7" : "#bbf7d0"} />))}
      <path d="M40 146 H150 L140 118 H50Z" fill={LIGHT} /><rect x="40" y="146" width="110" height="8" rx="3" fill={GOLD} />
      {[0, .7, 1.4].map((d, i) => <rect key={i} className="slide-down" style={{ animationDelay: `${d}s` }} x={62 + i * 18} y="86" width="14" height="18" rx="2" fill={i % 2 ? GOLD : SKY} />)}
      <path className="slide-down" d="M95 40 V78 M80 64 L95 80 L110 64" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function UsersArt({ className }) {
  return (
    <Svg className={className} label="Users and roles">
      <circle className="pulse-ring" cx="160" cy="88" r="46" fill="none" stroke={SKY} strokeWidth="2" />
      <circle className="pulse-ring" style={{ animationDelay: "1.2s" }} cx="160" cy="88" r="46" fill="none" stroke={GOLD} strokeWidth="2" />
      <g className="roll-spin-slow" style={{ transformOrigin: "160px 88px" }}>
        {[[160, 22, BLUE], [226, 88, GOLD], [160, 154, SKY], [94, 88, GREEN]].map(([x, y, c], i) => <g key={i}><circle cx={x} cy={y - 4} r="8" fill={c} /><path d={`M${x - 13} ${y + 14} C${x - 13} ${y + 2} ${x + 13} ${y + 2} ${x + 13} ${y + 14}Z`} fill={c} /></g>)}
      </g>
      <path className="bob" d="M160 50 L196 62 V92 C196 112 182 126 160 134 C138 126 124 112 124 92 V62Z" fill={GOLD} />
      <path className="bob" d="M160 58 L188 68 V92 C188 108 177 119 160 126 C143 119 132 108 132 92 V68Z" fill={BLUE} />
      <path className="bob" d="M146 92 l11 11 l20 -22" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function BackupArt({ className }) {
  return (
    <Svg className={className} label="Backup">
      <Floor y={164} />
      <path className="bob" d="M92 86 a28 28 0 0 1 14 -52 a38 38 0 0 1 72 6 a26 26 0 0 1 8 46Z" transform="translate(30 0)" fill="#fff" />
      <path className="slide-up" d="M160 96 V52 M142 68 L160 50 L178 68" stroke={BLUE} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {[0, 1, 2].map((i) => <line key={i} className="web-flow" x1={140 + i * 20} y1="102" x2={140 + i * 20} y2="132" stroke={SKY} strokeOpacity=".8" strokeWidth="3" strokeDasharray="5 6" />)}
      {[60, 116, 172].map((x, i) => (
        <g key={x} transform={`translate(${x + 24} 0)`}><rect x="0" y="134" width="52" height="26" rx="5" fill={LIGHT} stroke="#fff" strokeOpacity=".25" /><circle className="blink" style={{ animationDelay: `${i * .6}s` }} cx="10" cy="147" r="3.5" fill={GREEN} /><rect x="20" y="144" width="24" height="6" rx="3" fill="#fff" opacity=".4" /></g>
      ))}
    </Svg>
  );
}

export function ContactsArt({ className }) {
  // an address book with a bookmark tab, and three companies around it linked by dashed "connection" lines
  const nodes = [[44, 52, BLUE, 0], [276, 52, GOLD, .6], [276, 128, GREEN, 1.2], [44, 128, SKY, 1.8]];
  return (
    <Svg className={className} label="Companies directory">
      <Floor y={164} />
      {nodes.map(([x, y], i) => <path key={i} className="web-flow" d={`M${x} ${y} Q${x < 160 ? 100 : 220} ${y < 90 ? 70 : 118} 160 90`} stroke="#fff" strokeOpacity=".45" strokeWidth="2" strokeDasharray="4 6" fill="none" />)}
      {nodes.map(([x, y, c, d], i) => (
        <g key={i}>
          <circle className="pulse-ring" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r="16" fill="none" stroke={c} strokeWidth="2" />
          <g className="bob" style={{ animationDelay: `${d / 2}s` }}>
            <rect x={x - 15} y={y - 15} width="30" height="30" rx="8" fill={c} />
            <rect x={x - 8} y={y - 8} width="6" height="6" rx="1.5" fill="#fff" opacity=".9" /><rect x={x + 2} y={y - 8} width="6" height="6" rx="1.5" fill="#fff" opacity=".9" />
            <rect x={x - 8} y={y + 2} width="6" height="6" rx="1.5" fill="#fff" opacity=".9" /><rect x={x + 2} y={y + 2} width="6" height="6" rx="1.5" fill="#fff" opacity=".6" />
          </g>
        </g>
      ))}
      <g className="bob">
        <rect x="116" y="34" width="88" height="112" rx="8" fill={LIGHT} stroke="#fff" strokeOpacity=".25" strokeWidth="2" />
        <rect x="116" y="34" width="12" height="112" rx="6" fill={GOLD} />
        <circle cx="166" cy="70" r="14" fill="#fff" opacity=".95" />
        <path d="M144 112 C144 92 188 92 188 112Z" fill="#fff" opacity=".95" />
        {[118, 130].map((y, i) => <rect key={y} x="142" y={y} width={i ? 34 : 48} height="5" rx="2.5" fill="#fff" opacity=".4" />)}
        <path className="glow" d="M196 34 V58 L204 51 L212 58 V34Z" fill={PINK} />
      </g>
      <circle className="blink" cx="160" cy="154" r="3" fill={GREEN} />
    </Svg>
  );
}

export function FilesArt({ className }) {
  // an inbox tray: documents drop into it from a cloud while a "new" badge blinks
  return (
    <Svg className={className} label="Files inbox">
      <Floor y={164} />
      <path className="bob" d="M92 56 a22 22 0 0 1 10 -40 a30 30 0 0 1 56 5 a20 20 0 0 1 6 36Z" transform="translate(40 4)" fill="#fff" opacity=".95" />
      <path className="slide-down" d="M160 44 V70 M149 59 L160 72 L171 59" stroke={BLUE} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {[[110, 0, GOLD], [160, .7, SKY], [208, 1.4, GREEN]].map(([x, d, c], i) => (
        <g key={i} className="slide-down" style={{ animationDelay: `${d}s` }}>
          <path d={`M${x - 14} 82 H${x + 6} L${x + 14} 90 V112 H${x - 14}Z`} fill="#fff" />
          <path d={`M${x + 6} 82 V90 H${x + 14}Z`} fill={c} />
          <rect x={x - 8} y="96" width="16" height="3" rx="1.5" fill={c} /><rect x={x - 8} y="103" width="11" height="3" rx="1.5" fill="#94a3b8" />
        </g>
      ))}
      <path d="M62 116 H258 L246 156 H74Z" fill={LIGHT} stroke="#fff" strokeOpacity=".25" strokeWidth="2" strokeLinejoin="round" />
      <path d="M62 116 H112 L120 128 H200 L208 116 H258" fill="none" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />
      <circle className="blink" cx="238" cy="104" r="9" fill={PINK} /><circle cx="238" cy="104" r="3" fill="#fff" />
    </Svg>
  );
}

export function AbbreviationsArt({ className }) {
  // a dictionary: a Chinese term on one card, its English short form on the other, swapping arrows between them and letters floating up
  return (
    <Svg className={className} label="Abbreviations">
      <Floor y={164} />
      {/* open book */}
      <path d="M160 40 C130 30 84 30 52 42 V142 C84 130 130 130 160 140Z" fill={WHITE} />
      <path d="M160 40 C190 30 236 30 268 42 V142 C236 130 190 130 160 140Z" fill="#fff" />
      <path d="M160 40 V140" stroke={NAVY} strokeOpacity=".35" strokeWidth="2" />
      <path d="M52 142 C84 130 130 130 160 140 C190 130 236 130 268 142 V150 C236 138 190 138 160 148 C130 138 84 138 52 150Z" fill={GOLD} />
      {/* ruled lines of the two pages */}
      {[84, 100, 116].map((y, i) => <rect key={`l${y}`} x="68" y={y} width={i === 1 ? 52 : 70} height="5" rx="2.5" fill={SKY} opacity=".55" />)}
      {[84, 100, 116].map((y, i) => <rect key={`r${y}`} x="176" y={y} width={i === 2 ? 50 : 70} height="5" rx="2.5" fill={GOLD} opacity=".6" />)}
      {/* left card: Chinese term / right card: English short form (they bob in turn) */}
      <g className="bob"><rect x="66" y="46" width="62" height="30" rx="7" fill={BLUE} /><text x="97" y="68" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff" fontFamily="'Noto Sans SC','Microsoft YaHei',sans-serif">缩写</text></g>
      <g className="bob" style={{ animationDelay: ".6s" }}><rect x="192" y="46" width="62" height="30" rx="7" fill={GOLD} /><text x="223" y="68" textAnchor="middle" fontSize="19" fontWeight="800" fill={NAVY} fontFamily="Arial,sans-serif">ABC</text></g>
      {/* swapping arrows between the cards */}
      <g stroke={NAVY} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <g className="slide-up"><path d="M140 52 H178 M170 45 L178 52 L170 59" /></g>
        <g className="slide-down" style={{ animationDelay: "1.1s" }}><path d="M180 68 H142 M150 61 L142 68 L150 75" /></g>
      </g>
      {/* letters / characters rising from the book */}
      {[[40, "A", 0], [278, "字", .7], [56, "字", 1.4], [262, "B", 2]].map(([x, ch, d], i) => (
        <text key={i} className="slide-up" style={{ animationDelay: `${d}s` }} x={x} y="36" textAnchor="middle" fontSize="16" fontWeight="700" fill={i % 2 ? GREEN : SKY} fontFamily="'Noto Sans SC','Microsoft YaHei',Arial,sans-serif">{ch}</text>
      ))}
      <circle className="blink" cx="160" cy="34" r="3.5" fill={GREEN} />
    </Svg>
  );
}

export const ART = { marketing: SalesArt, abbreviations: AbbreviationsArt, blow: BlowArt, print: PrintArt, coat: CoatArt, deliveries: DeliveryArt, missing: MissingArt, reports: ReportsArt, sales: SalesArt, customers: CustomersArt, contacts: ContactsArt, files: FilesArt, import: ImportArt, users: UsersArt, backup: BackupArt };
const ACCENT = { abbreviations: "#f472b6", blow: "#38bdf8", print: "#f2b01e", coat: "#34d399", deliveries: "#1e88d0", missing: "#f59e0b", reports: "#a78bfa", sales: "#f2b01e", customers: "#38bdf8", contacts: "#f472b6", files: "#34d399", import: "#34d399", users: "#f2b01e", backup: "#38bdf8" };

// Header of every page: title + subtitle (+ action buttons) on one side, the animated machine / scene of the section on the other.
export default function PageBanner({ art, title, sub, children, hideTitleOnMobile = true, actionsClass = "flex" }) {
  const Art = ART[art] || DeliveryArt;
  return (
    <section className="brand-bg relative mb-4 overflow-hidden rounded-2xl text-white shadow-sm sm:mb-6" style={{ borderBottom: `4px solid ${ACCENT[art] || GOLD}` }}>
      <div className="dots pointer-events-none absolute inset-0" />
      <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
        <div className="min-w-0 flex-1">
          <h1 className={`${hideTitleOnMobile ? "hidden lg:block" : ""} text-xl font-bold sm:text-2xl`}>{title}</h1>
          {sub && <p className="text-xs leading-relaxed text-sky-100/90 sm:mt-1 sm:text-sm">{sub}</p>}
          {children && <div className={`mt-3 flex-wrap items-center gap-2 ${actionsClass}`}>{children}</div>}
        </div>
        <Art className="h-24 w-[10.5rem] shrink-0 drop-shadow-lg sm:h-32 sm:w-56 lg:h-36 lg:w-64" />
      </div>
    </section>
  );
}
