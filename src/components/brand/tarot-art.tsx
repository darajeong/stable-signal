/** 오늘의 면접 운세 카드 그림 (직접 그린 SVG). 네이비 밤하늘 + 금박 테두리, 앞면은 아치 창 안에 카드마다 다른 그림 */
import * as React from "react";

const IVORY = "#FFF6D8";
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const f = (n: number) => Number(n.toFixed(2));
/** 네 갈래로 반짝이는 별 */
const spark = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;
/** 가운데에서 뻗는 뾰족한 빛살 하나 */
const ray = (deg: number, from: number, to: number, half: number) => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return `M${f(c * from - s * half)} ${f(s * from + c * half)}L${f(c * to)} ${f(s * to)}L${f(c * from + s * half)} ${f(s * from - c * half)}Z`;
};
const spokes = (count: number, from: number, to: number) => Array.from({ length: count }, (_, i) => {
  const a = (i / count) * Math.PI * 2;
  return `M${f(Math.cos(a) * from)} ${f(Math.sin(a) * from)}L${f(Math.cos(a) * to)} ${f(Math.sin(a) * to)}`;
}).join("");

/** 한쪽은 밝고 한쪽은 어두워 입체로 보이는 별 */
function Facet({ long, wide, light, dark }: { long: number; wide: number; light: string; dark: string }) {
  return <>{[0, 90, 180, 270].map((deg) => (
    <g key={deg} transform={`rotate(${deg})`}><path d={`M0 ${-long}L${wide} ${-wide}L0 0Z`} fill={dark} /><path d={`M0 ${-long}L${-wide} ${-wide}L0 0Z`} fill={light} /></g>
  ))}</>;
}

/** 그림마다 가로세로 -50~50 안에 그린다. gold: 금색 칠, orb: 카드 색으로 빛나는 칠 */
function motifArt(motif: string, { gold, orb, color }: { gold: string; orb: string; color: string }): React.ReactNode {
  const line = (width = 2, opacity = 1) => ({ fill: "none", stroke: gold, strokeWidth: width, strokeOpacity: opacity, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
  switch (motif) {
    case "antenna": return <>
      {[17, 28, 39].map((r, i) => <g key={r}><path d={`M${f(r * 0.77)} ${f(-18 - r * 0.64)}A${r} ${r} 0 0 1 ${f(r * 0.77)} ${f(-18 + r * 0.64)}`} {...line(2.6, 1 - i * 0.25)} /><path d={`M${f(-r * 0.77)} ${f(-18 - r * 0.64)}A${r} ${r} 0 0 0 ${f(-r * 0.77)} ${f(-18 + r * 0.64)}`} {...line(2.6, 1 - i * 0.25)} /></g>)}
      <path d="M-15 46L-2 -8h4L15 46" {...line(2.6)} /><path d="M-12.5 36h25M-9.5 24h19M-7 13h14M-12.5 36L9.5 24M12.5 36L-9.5 24M-9.5 24L7 13M9.5 24L-7 13" {...line(1.2, 0.8)} /><path d="M-23 46h46" {...line(3)} />
      <circle cy="-18" r="9" fill={orb} stroke={gold} strokeWidth="1.6" />
    </>;
    case "compass": return <>
      <circle r="43" fill="#0E1136" fillOpacity=".55" stroke={gold} strokeWidth="3.4" /><circle r="35" {...line(1, 0.8)} /><path d={spokes(24, 36.5, 40)} {...line(1, 0.9)} />
      <g transform="rotate(45)"><Facet long={21} wide={5} light={IVORY} dark={color} /></g><Facet long={33} wide={7} light={IVORY} dark={gold} />
      <circle r="5.5" fill={orb} stroke={gold} strokeWidth="1.4" />
    </>;
    case "bridge": return <>
      <circle cy="-27" r="14" fill={orb} />
      <path d="M-50 19Q-36 15 -24 -13Q0 29 24 -13Q36 15 50 19" {...line(2.2)} /><path d="M-41 16v6M-33 9v12M-14 5v15M-7 10v10M0 11v9M7 10v10M14 5v15M33 9v12M41 16v6" {...line(1.1, 0.75)} />
      <path d="M-27 -16h6v52h-6zM21 -16h6v52h-6zM-29.5 -19h11v4h-11zM18.5 -19h11v4h-11z" fill={gold} /><path d="M-52 23Q0 16 52 23" {...line(3.6)} />
      <path d="M-46 38h22M-14 38h28M24 38h22M-36 45h24M-4 45h26M30 45h10" {...line(1.4, 0.6)} />
    </>;
    case "lantern": return <>
      <circle cy="-4" r="36" fill={color} fillOpacity=".22" /><circle cy="-43" r="6" {...line(2.6)} />
      <path d="M-15 -29L-8 -37H8L15 -29Z" fill={gold} /><path d="M-16 -28H16L20 22H-20Z" fill={color} fillOpacity=".3" stroke={gold} strokeWidth="2.4" strokeLinejoin="round" /><path d="M-7 -28L-9 22M7 -28L9 22" {...line(1, 0.55)} />
      <path d="M0 -18C13 -3 12 15 0 17C-12 15 -13 -3 0 -18Z" fill={orb} /><path d="M0 -3C5.5 4 5.5 12 0 13.5C-5.5 12 -5.5 4 0 -3Z" fill={IVORY} />
      <path d="M-24 22H24L18 31H-18Z" fill={gold} /><path d="M0 31v7M-4 45l4 -7l4 7" {...line(1.8)} />
    </>;
    case "orbit": return <g transform="rotate(-22)">
      <path d="M-49 0A49 16 0 0 1 49 0" {...line(3, 0.7)} /><circle r="24" fill={orb} /><path d="M-22 -9Q0 -2 22 -9M-23.5 5Q0 13 23.5 5" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="2.4" />
      <path d="M-49 0A49 16 0 0 0 49 0" {...line(4)} /><path d="M-41 0A41 11.5 0 0 0 41 0" {...line(1.2, 0.7)} /><circle cx="38" cy="-24" r="5" fill={gold} /><circle cx="-34" cy="27" r="3.4" fill={IVORY} />
    </g>;
    case "key": return <g transform="rotate(28)">
      <circle cy="-25" r="17" {...line(5.4)} /><circle cy="-25" r="11.5" {...line(0.9, 0.7)} /><path d="M0 -34.5L7.5 -25L0 -15.5L-7.5 -25Z" fill={orb} stroke={IVORY} strokeWidth=".8" />
      <circle cy="-47" r="4.4" fill={gold} /><circle cx="-21.5" cy="-25" r="3.6" fill={gold} /><circle cx="21.5" cy="-25" r="3.6" fill={gold} />
      <rect x="-8" y="-8" width="16" height="5" rx="2.5" fill={gold} /><rect x="-5.5" y="-1.5" width="11" height="3.6" rx="1.8" fill={gold} /><rect x="-3" y="-4" width="6" height="53" rx="2.6" fill={gold} /><path d="M2 27h15v6.5h-6v4h6V45H2z" fill={gold} />
    </g>;
    case "seed": return <>
      <path d="M-38 34Q0 18 38 34Q0 45 -38 34Z" fill="#0E1136" stroke={gold} strokeWidth="1.8" /><path d="M0 31C-3 14 3 3 0 -14" {...line(3.4)} />
      <path d="M0 4C-9 -21 -30 -25 -43 -23C-41 -5 -24 11 0 4Z" fill={orb} stroke={gold} strokeWidth="1.8" /><path d="M-4 1C-14 -10 -25 -16 -35 -18" {...line(1.1, 0.8)} />
      <path d="M0 -10C5 -35 24 -45 41 -45C42 -25 25 -6 0 -10Z" fill={orb} stroke={gold} strokeWidth="1.8" /><path d="M5 -14C13 -26 23 -34 33 -38" {...line(1.1, 0.8)} />
      <path d="M0 40v8M-9 40q-4 5 -11 6M9 40q4 5 11 6" {...line(1.4, 0.7)} />
    </>;
    case "mirror": return <>
      <path d="M-3.6 20L-5 43a5 5 0 0 0 10 0L3.6 20Z" fill={gold} /><ellipse cy="-13" rx="25" ry="31" fill={orb} fillOpacity=".85" stroke={gold} strokeWidth="5" /><ellipse cy="-13" rx="19.5" ry="25.5" {...line(0.9, 0.8)} />
      <path d="M-9 -31Q-16 -20 -13 -5" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.6" strokeLinecap="round" /><path d={spark(7, -14, 10)} fill={IVORY} />
      <circle cy="21" r="5.4" fill={gold} /><circle cy="-47" r="4" fill={gold} /><circle cx="-28.5" cy="-13" r="3.2" fill={gold} /><circle cx="28.5" cy="-13" r="3.2" fill={gold} />
    </>;
    case "wave": return <>
      <circle cx="20" cy="-30" r="14" fill={IVORY} fillOpacity=".92" />
      <path d="M-50 42C-46 6 -24 -22 5 -20C25 -18 33 -3 23 8C19 1 10 -1 4 4C-6 13 2 30 21 34C34 37 44 34 50 29V46H-50Z" fill={orb} stroke={gold} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M-40 40C-36 14 -19 -7 5 -9M-28 41C-25 22 -15 7 -2 1M-15 42C-14 32 -10 24 -5 18" {...line(1.3, 0.85)} />
      <circle cx="28" cy="12" r="2.4" fill={IVORY} /><circle cx="33" cy="4" r="1.8" fill={IVORY} /><circle cx="21" cy="15" r="1.7" fill={IVORY} /><path d="M-50 47q12.5 -9 25 0t25 0t25 0t25 0" {...line(2.4)} />
    </>;
    case "star": return <>
      <path d="M-40 30L-24 2L2 14L20 -10L6 -38M20 -10L43 -28" {...line(1.3, 0.8)} strokeDasharray="1 4" />
      {[[-40, 30, 8], [-24, 2, 7], [2, 14, 8], [6, -38, 9], [43, -28, 7]].map(([x, y, r]) => <path key={x} d={spark(x, y, r)} fill={gold} />)}
      <circle cx="20" cy="-10" r="15" fill={color} fillOpacity=".3" /><g transform="translate(20 -10)"><Facet long={22} wide={5} light={IVORY} dark={gold} /></g>
    </>;
    case "lighthouse": return <>
      <path d="M0 -29L-62 -50V-8Z" fill={color} fillOpacity=".42" /><path d="M0 -29L62 -50V-8Z" fill={color} fillOpacity=".42" />
      <path d="M-9 -18L-14 37H14L9 -18Z" fill={IVORY} /><path d="M-10.1 -6H10.1L11.3 7H-11.3ZM-12.4 19H12.4L13.5 31H-13.5Z" fill={color} />
      <rect x="-14" y="-22" width="28" height="4.6" rx="1.6" fill={gold} /><rect x="-7" y="-36" width="14" height="14" fill={IVORY} stroke={gold} strokeWidth="1.8" /><path d="M-11 -36L0 -48L11 -36Z" fill={gold} />
      <path d="M-38 46Q-28 33 -15 36H15Q29 33 38 46Z" fill="#0E1136" stroke={gold} strokeWidth="1.8" />
    </>;
    default: return <>
      <g transform="translate(0 16)">{Array.from({ length: 11 }, (_, i) => <path key={i} d={ray(-172 + i * 16.4, 27, i % 2 ? 39 : 52, 3.2)} fill={gold} />)}<path d="M-22 0A22 22 0 0 1 22 0Z" fill={orb} stroke={gold} strokeWidth="2.4" strokeLinejoin="round" /></g>
      <path d="M-52 16H52" {...line(3)} /><path d="M-36 25H36" {...line(2.2, 0.8)} /><path d="M-25 33H25" {...line(2, 0.6)} /><path d="M-14 41H14" {...line(1.8, 0.4)} />
    </>;
  }
}

/** 두 면이 함께 쓰는 색: 한 화면에 여러 장이 있어도 섞이지 않게 카드마다 다른 이름을 쓴다 */
function Paints({ id, color = "#818CF8" }: { id: string; color?: string }) {
  return (
    <defs>
      <linearGradient id={`${id}gold`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FCEDBE" /><stop offset=".5" stopColor="#E0B964" /><stop offset="1" stopColor="#B4843A" /></linearGradient>
      {/* 가로세로로 곧은 선은 상자 크기가 0이라 위 색이 안 칠해진다. 카드 전체를 기준으로 한 색을 따로 둔다 */}
      <linearGradient id={`${id}line`} gradientUnits="userSpaceOnUse" x1="-60" y1="-60" x2="60" y2="60"><stop offset="0" stopColor="#FCEDBE" /><stop offset=".5" stopColor="#E6C275" /><stop offset="1" stopColor="#B98A40" /></linearGradient>
      <linearGradient id={`${id}navy`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#262B6B" /><stop offset=".55" stopColor="#171A4A" /><stop offset="1" stopColor="#0E1034" /></linearGradient>
      <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#141745" /><stop offset="1" stopColor="#2F3583" /></linearGradient>
      <radialGradient id={`${id}glow`}><stop offset="0" stopColor={color} stopOpacity=".55" /><stop offset=".6" stopColor={color} stopOpacity=".16" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
      <radialGradient id={`${id}orb`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".3" stopColor={color} /><stop offset="1" stopColor={color} stopOpacity=".72" /></radialGradient>
    </defs>
  );
}

const CORNERS = [[1, 0, 0], [-1, 200, 0], [1, 0, 300], [-1, 200, 300]] as const;
function Frame({ gold }: { gold: string }) {
  return (
    <>
      <rect x="6" y="6" width="188" height="288" rx="11" fill="none" stroke={gold} strokeWidth="1.8" />
      <rect x="11" y="11" width="178" height="278" rx="8" fill="none" stroke={gold} strokeOpacity=".5" strokeWidth=".8" />
      {CORNERS.map(([sx, x, y]) => (
        <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${sx} ${y ? -1 : 1})`}>
          <path d="M17 37Q17 17 37 17M17 29Q25 25 29 17" fill="none" stroke={gold} strokeWidth="1.1" /><path d={spark(20.5, 20.5, 4)} fill={gold} />
        </g>
      ))}
    </>
  );
}

const WINDOW = "M27 243V97A73 73 0 0 1 173 97V243Z";
const STARS = [[42, 92, 1.1], [54, 66, 0.9], [78, 46, 1.2], [122, 44, 0.9], [146, 64, 1.2], [160, 96, 0.9], [38, 128, 0.9], [163, 134, 1.1], [40, 168, 1.1], [160, 176, 0.9], [100, 60, 0.8], [66, 88, 0.8], [136, 90, 0.8]];

/** 앞면: 아치 창 안의 그림. 카드 이름은 화면 글자로 아래 빈자리에 얹는다 */
export function TarotArt({ motif, color, index }: { motif: string; color: string; index: number }) {
  const id = React.useId().replace(/[^\w]/g, "");
  const u = (name: string) => `url(#${id}${name})`;
  return (
    <svg viewBox="0 0 200 300" className="absolute inset-0 h-full w-full" aria-hidden>
      <Paints id={id} color={color} />
      <clipPath id={`${id}clip`}><path d={WINDOW} /></clipPath>
      <rect width="200" height="300" rx="14" fill={u("navy")} />
      <g clipPath={u("clip")}>
        <rect x="20" y="20" width="160" height="230" fill={u("sky")} />
        <g transform="translate(100 136)"><path d={spokes(36, 58, 150)} stroke="#E6C275" strokeOpacity=".16" strokeWidth="1.2" /><circle r="92" fill={u("glow")} /><circle r="62" fill="none" stroke="#E6C275" strokeOpacity=".35" strokeWidth=".8" strokeDasharray="1 5" strokeLinecap="round" /></g>
        {STARS.map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={IVORY} fillOpacity=".85" />)}
        <path d={spark(48, 108, 5) + spark(152, 114, 4.5) + spark(128, 58, 4) + spark(68, 62, 3.6)} fill={IVORY} />
        <path d="M20 224Q58 204 100 219T182 210V250H20Z" fill="#0B0D2B" fillOpacity=".55" /><path d="M20 235Q70 218 116 232T182 226V250H20Z" fill="#0B0D2B" fillOpacity=".85" />
      </g>
      <path d={WINDOW} fill="none" stroke={u("gold")} strokeWidth="1.8" /><path d="M31.5 239V97A68.5 68.5 0 0 1 168.5 97V239Z" fill="none" stroke={u("gold")} strokeOpacity=".4" strokeWidth=".7" />
      <g transform="translate(100 140) scale(1.12)">{motifArt(motif, { gold: u("line"), orb: u("orb"), color })}</g>
      <Frame gold={u("gold")} />
      <circle cx="100" cy="24" r="12" fill="#141745" stroke={u("gold")} strokeWidth="1.4" /><text x="100" y="27.4" textAnchor="middle" fontSize="9.5" fontWeight="600" letterSpacing=".4" fill="#FCEDBE">{ROMAN[index] ?? ""}</text>
    </svg>
  );
}

/** 뒷면: 위아래를 뒤집어도 같은 무늬. 가운데는 해와 달, 위아래는 신호 물결 */
export function TarotBack() {
  const id = React.useId().replace(/[^\w]/g, "");
  const u = (name: string) => `url(#${id}${name})`;
  const gold = u("line");
  const half = (
    <>
      <path d={spark(0, -104, 8)} fill={gold} />
      {[17, 27, 37].map((r, i) => <path key={r} d={`M${f(-r * 0.72)} ${f(-104 + r * 0.7)}A${r} ${r} 0 0 0 ${f(r * 0.72)} ${f(-104 + r * 0.7)}`} fill="none" stroke={gold} strokeWidth="1.5" strokeOpacity={0.9 - i * 0.25} strokeLinecap="round" />)}
      <path d={spark(-60, -78, 4) + spark(60, -78, 4) + spark(-40, -108, 3) + spark(40, -108, 3)} fill={IVORY} fillOpacity=".9" />
      {[[-66, -52], [66, -52], [-48, -90], [48, -90], [-24, -120], [24, -120]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.1" fill={IVORY} fillOpacity=".7" />)}
    </>
  );
  return (
    <svg viewBox="0 0 200 300" className="absolute inset-0 h-full w-full" aria-hidden>
      <Paints id={id} />
      <pattern id={`${id}net`} width="16" height="16" patternUnits="userSpaceOnUse"><path d="M8 0L16 8L8 16L0 8Z" fill="none" stroke="#AEB6FF" strokeOpacity=".1" strokeWidth=".8" /></pattern>
      <rect width="200" height="300" rx="14" fill={u("navy")} /><rect x="11" y="11" width="178" height="278" rx="8" fill={u("net")} />
      <g transform="translate(100 150)">
        <circle r="96" fill={u("glow")} />{half}<g transform="rotate(180)">{half}</g>
        {Array.from({ length: 24 }, (_, i) => <path key={i} d={ray(i * 15, 33, i % 2 ? 45 : 58, i % 2 ? 2 : 3.2)} fill={gold} fillOpacity={i % 2 ? 0.7 : 1} />)}
        <circle r="30" fill="#12153F" stroke={gold} strokeWidth="2" /><circle r="25.5" fill="none" stroke={gold} strokeOpacity=".5" strokeWidth=".8" />
        <path d="M6 -18A18.5 18.5 0 1 0 6 18A14.5 14.5 0 1 1 6 -18Z" fill={gold} /><path d={spark(7, 0, 9)} fill={IVORY} />
      </g>
      <Frame gold={u("gold")} />
    </svg>
  );
}
