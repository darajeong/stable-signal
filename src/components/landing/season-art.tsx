/**
 * 첫 화면 계절 장식의 그림. 계절마다 세 가지가 있다: 날리는 것, 입력창 윗변에 놓인 것, 합격 편지를 싣고 가는 시그.
 * 색 변수(--winter-*)는 season.tsx의 SeasonWindow가 정한다.
 */
import * as React from "react";
import { Sig } from "@/components/brand/sig";

const EDGE = { strokeWidth: 1.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const MAPLE = "M12 1.5l2 4.3 3-1.7-.7 4.6 4.4-1-1.3 2.9 2.9 1.7-4.8 3.3.8 2.3-5.4-.9v5.5h-1.8V17l-5.4.9.8-2.3-4.8-3.3 2.9-1.7-1.3-2.9 4.4 1L7 4.100l3 1.700z";
const GINKGO = "M11.4 22c.2-3.6-.1-6-.9-8.300C6.3 14 3 11.5 2 7.400c2.6-3.1 6.3-4 9-3.200l1 3.3 1-3.300c2.7-.8 6.4.1 9 3.2-1 4.1-4.3 6.6-8.5 6.3-.8 2.3-1 4.7-.8 8.300z";

/* ---------- 날리는 것 ---------- */

export function Crystal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a} 12 12)`} d="M12 2v20M9 4.5l3 2.5 3-2.5M9 19.5l3-2.5 3 2.5" />)}
    </svg>
  );
}

export function Petal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ rotate: `${(size * 47) % 360}deg` }}>
      <path d="M12 22C6 18 3 12.5 4.5 7.5 5.5 4.200 8.5 2.5 11 3.200L12 5l1-1.800c2.5-.7 5.5 1 6.5 4.300C21 12.5 18 18 12 22Z" fill="currentColor" /><path d="M12 19V10" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function Bubble({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" strokeWidth="1.6" fill="currentColor" fillOpacity=".14" /><path d="M6.5 10.500c.6-2 1.9-3.4 3.9-4" strokeWidth="2" />
    </svg>
  );
}

export function Leaf({ size, ginkgo }: { size: number; ginkgo?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24"><path d={ginkgo ? GINKGO : MAPLE} fill="currentColor" /></svg>;
}

/* ---------- 입력창 윗변에 놓인 것 ---------- */

const snow = { fill: "url(#winter-snow)", stroke: "var(--winter-edge)", strokeWidth: 1, strokeLinejoin: "round" as const };

/** 입력창 윗변에 쌓인 눈. 모서리(28px)를 따라 흘러내린다 */
export function Drifts() {
  return (
    <>
      <svg width="0" height="0" className="absolute"><defs><linearGradient id="winter-snow" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stopColor="var(--winter-snow)" /><stop offset="1" stopColor="var(--winter-shade)" /></linearGradient></defs></svg>
      <svg className="absolute -top-[21px] -left-[9px] w-[200px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.1)]" viewBox="0 0 200 48" fill="none">
        <path {...snow} d="M10 42C7 29 18 13 40 12c12-8 31-6 43-1 15-8 42-7 57 1 15-4 33 1 46 9 5 3 2 7-4 6-11-2-19 4-30 1-12-4-22 5-34 1-15-4-24 6-37 2-13-4-22 2-34 0-13-1-22 4-27 12-2 4-9 4-10-1Z" />
      </svg>
      <svg className="absolute -top-[13px] left-[42%] hidden w-[130px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.1)] sm:block" viewBox="0 0 130 28" fill="none">
        <path {...snow} d="M4 16C14 9 27 11 36 7c13-6 32-5 43 0 15-3 33 1 46 8 5 3 1 6-5 5-11-1-17 4-28 1-10-3-18 4-30 1-11-3-21 2-31-1-10-2-19 1-26-1-4-1-4-3-1-4Z" />
      </svg>
      <svg className="absolute -top-[19px] -right-[8px] w-[150px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.1)] sm:w-[190px]" viewBox="0 0 190 46" fill="none">
        <path {...snow} d="M179 41c5-13-6-27-27-29-13-8-30-7-42-1-17-7-40-4-55 3-16-2-32 1-44 7-5 3-2 6 4 6 12-1 19 3 31 0 13-3 21 4 34 1 13-4 24 4 37 1 14-4 23 1 32 1 11 0 18 4 21 11 2 5 7 5 9 0Z" />
      </svg>
    </>
  );
}

/** 다섯 잎 꽃 한 송이 (중심 x, y) */
function Blossom({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} transform={`rotate(${a})`} cy="-5.6" rx="4.3" ry="5.2" fill={color} stroke="#ec8fb0" strokeWidth=".7" />)}
      <circle r="2.7" fill="#fbbf24" />
    </g>
  );
}

/** 풀잎과 꽃. [줄기 x, 높이, 꽃 크기, 색] */
function Garden({ width, flowers, className }: { width: number; flowers: [number, number, number, string][]; className: string }) {
  const blades = Array.from({ length: Math.floor(width / 7) }, (_, i) => i * 7 + 4);
  return (
    <svg className={className} width={width} height="44" viewBox={`0 0 ${width} 44`} fill="none">
      {blades.map((x, i) => <path key={x} d={`M${x} 42q${i % 2 ? 1 : -1} -6 ${i % 2 ? 4 : -4} -${8 + ((i * 5) % 7)}q5 3 ${i % 2 ? 1 : 7} ${8 + ((i * 5) % 7)}Z`} fill={i % 3 ? "#8fcf9b" : "#6fbd84"} />)}
      {flowers.map(([x, h, r, color]) => (
        <g key={x}>
          <path d={`M${x} 42V${42 - h}`} stroke="#5fae76" strokeWidth="1.8" strokeLinecap="round" />
          <path d={`M${x} ${42 - h / 3}q6 -1 8 -6q-7 0 -8 6Z`} fill="#6fbd84" />
          <Blossom x={x} y={42 - h} r={r} color={color} />
        </g>
      ))}
    </svg>
  );
}

export function SpringEdge() {
  return (
    <>
      <Garden width={104} className="absolute -top-[40px] left-[22px]" flowers={[[14, 15, 8, "#ffd3e1"], [38, 25, 10, "#fbb6cc"], [64, 14, 7, "#fff"], [86, 19, 8, "#ffd3e1"]]} />
      <Garden width={62} className="absolute -top-[40px] left-[46%] hidden sm:block" flowers={[[16, 17, 8, "#fff"], [42, 23, 9, "#fbb6cc"]]} />
      <Garden width={90} className="absolute -top-[40px] right-[22px]" flowers={[[14, 17, 8, "#fbb6cc"], [40, 14, 7, "#fff"], [66, 25, 10, "#ffd3e1"]]} />
    </>
  );
}

/** 옆으로 흐르는 물결과 파라솔 */
export function SummerEdge() {
  const wave = (h: number) => `M0 ${h}${"q15 -9 30 0t30 0".repeat(24)}V26H0Z`;
  return (
    <>
      <svg className="absolute -top-[52px] right-[34px]" width="58" height="56" viewBox="0 0 58 56" fill="none">
        <g transform="rotate(12 29 50)">
          <path d="M29 12v42" stroke="#b98a4e" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M4 26C6 12 16 5 29 5s23 7 25 21c-4-3-8-3-12.5 0-4-3-8.5-3-12.5 0-4-3-8.5-3-12.5 0C12 23 8 23 4 26Z" fill="#fff" stroke="#ef7f6d" {...EDGE} />
          <path d="M16.5 26C17 15 22 8 29 5c-13 0-23 7-25 21 4-3 8-3 12.5 0ZM29 26c4-3 8.5-3 12.5 0C41 15 36 8 29 5c0 0 0 21 0 21Z" fill="#fb9a88" />
          <circle cx="29" cy="4" r="2" fill="#ef7f6d" />
        </g>
      </svg>
      <div className="absolute inset-x-[10px] -top-[17px] h-[22px] overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_7%,#000_93%,transparent)]">
        <style>{`@keyframes season-wave{to{transform:translateX(-60px)}}`}</style>
        <svg className="absolute top-0 left-0 motion-safe:animate-[season-wave_5s_linear_infinite_reverse]" width="1440" height="26" viewBox="0 0 1440 26"><path d={wave(9)} fill="#a9dcf7" /></svg>
        <svg className="absolute top-0 left-0 motion-safe:animate-[season-wave_3.500s_linear_infinite]" width="1440" height="26" viewBox="0 0 1440 26"><path d={wave(14)} fill="#6fc3ee" /></svg>
      </div>
    </>
  );
}

const LEAF_COLORS = ["#e07a3f", "#e9b23c", "#d2553d", "#efc75e", "#c96a35"];

/** 쌓인 낙엽. [x, y, 크기, 돌린 각도] */
function Pile({ width, leaves, className }: { width: number; leaves: [number, number, number, number][]; className: string }) {
  return (
    <svg className={className} width={width} height="40" viewBox={`0 0 ${width} 40`}>
      {leaves.map(([x, y, size, turn], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size / 24}) translate(-12 -12)`}>
          <path d={i % 3 === 1 ? GINKGO : MAPLE} fill={LEAF_COLORS[i % LEAF_COLORS.length]} stroke="#fff" strokeOpacity=".55" strokeWidth=".8" />
        </g>
      ))}
    </svg>
  );
}

export function AutumnEdge() {
  return (
    <>
      <Pile width={150} className="absolute -top-[29px] left-[6px]" leaves={[[18, 31, 20, -50], [36, 26, 22, 20], [56, 22, 25, -15], [78, 26, 22, 40], [98, 28, 20, -30], [46, 31, 20, 80], [68, 32, 21, -70], [88, 33, 18, 15], [118, 32, 16, 60]]} />
      <Pile width={96} className="absolute -top-[29px] left-[44%] hidden sm:block" leaves={[[14, 33, 16, 30], [32, 29, 20, -25], [52, 27, 22, 35], [70, 31, 18, -50], [42, 34, 17, 75], [84, 34, 14, 10]]} />
      <Pile width={150} className="absolute -top-[29px] right-[6px]" leaves={[[30, 33, 16, 25], [50, 29, 20, -35], [70, 25, 23, 15], [94, 22, 25, -20], [114, 27, 22, 50], [60, 33, 18, 80], [84, 32, 21, -65], [104, 33, 19, 5], [132, 32, 19, 40]]} />
    </>
  );
}

/* ---------- 합격 편지를 싣고 가는 시그 ---------- */

function Letter({ x = 12, y = 20, scale = 1, turn = -5 }: { x?: number; y?: number; scale?: number; turn?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale}) rotate(${turn} 20 14)`}>
      <rect width="42" height="28" rx="4" fill="var(--surface)" stroke="var(--primary)" strokeWidth="2" />
      <path d="M1 3l20 14L41 3" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="21" cy="16.5" r="6.5" fill="#ef5f6b" />
      <path d="M18 16.500l2.3 2.3 4-4.3" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** 계절 소품을 걸친 시그. children은 시그와 같은 64x64 자리에 그린다 */
function DressedSig({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <Sig size={size} mood="cheer" />
      <svg className="absolute inset-0 overflow-visible" width={size} height={size} viewBox="0 0 64 64" fill="none">{children}</svg>
    </span>
  );
}

/** 탈것(그림 118x66, 바닥이 윗변에 닿는다)과 그 위의 시그 */
function Ride({ art, sig, at }: { art: React.ReactNode; sig: React.ReactNode; at: string }) {
  return (
    <span className="relative flex w-[118px] origin-bottom-left scale-[.54] items-end sm:scale-[.68]">
      <svg width="118" height="66" viewBox="0 0 118 66" fill="none" className="overflow-visible">{art}</svg>
      <span className={at}>{sig}</span>
    </span>
  );
}

/** 겨울: 목도리를 두르고 썰매를 탄다 */
export function WinterRide() {
  return (
    <Ride
      at="absolute bottom-[14px] left-[50px]"
      art={<><path d="M16 50h70M28 50v9M74 50v9M8 60h84c10 0 15-5 15-12" stroke="var(--winter-wood)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /><Letter /></>}
      sig={<DressedSig size={48}>
        <path {...snow} strokeWidth={1.1} d="M18.5 23.5C19 17.5 25 14.5 31 15.2c7-1.2 14 2 14.7 8 .3 2.4-2.4 2.8-3.9 1.3-1.8-1.7-3.8.9-6 0-2-.9-3.7 1.2-5.8.2-2-.9-3.7 1.1-5.8.4-1.9-.7-5.9 1.7-5.7-1.6Z" />
        <path d="M40 48.5c3 4.5 3.5 9.5 2.6 15.5l6.9.8c1-6.6.3-12.3-3.2-17.8Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M43.3 58.5l6.7.6" stroke="#fff" strokeWidth="1.8" />
        <path d="M13.7 44.2C22 51 42 51 50.3 44.2c1.8 1.7 1.7 4.6.2 6.2C41 57.6 23 57.6 13.5 50.4c-1.5-1.6-1.6-4.5.2-6.2Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M22.5 48.7l-1.3 5.5M32 50v5.7M41.5 48.7l1.3 5.5" stroke="#fff" strokeWidth="1.8" />
      </DressedSig>}
    />
  );
}

/** 봄: 머리에 꽃을 꽂고 자전거를 탄다. 편지는 앞 바구니에 */
export function SpringRide() {
  const wheel = (x: number) => (
    <g className="motion-safe:animate-[season-wheel_2.400s_linear_infinite]" style={{ transformOrigin: `${x}px 50px` }}>
      <circle cx={x} cy="50" r="11" fill="var(--surface)" stroke="#5b6472" strokeWidth="2.6" /><path d={`M${x - 10} 50h20M${x} 40v20`} stroke="#aab2bf" strokeWidth="1.3" /><circle cx={x} cy="50" r="2" fill="#5b6472" />
    </g>
  );
  return (
    <Ride
      at="absolute bottom-[17px] left-[22px]"
      art={<>
        <style>{`@keyframes season-wheel{to{transform:rotate(360deg)}}`}</style>
        {wheel(24)}{wheel(92)}
        <path d="M24 50l22-4h32l14 4M46 46l6 8h16l10-8M78 46l5-18h-8" stroke="#ef8fae" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <Letter x={84} y={9} scale={0.72} turn={8} />
        <path d="M82 24h34l-4 15H86Z" fill="#d9a766" stroke="#b07f3f" {...EDGE} /><path d="M84 29h30M85.5 34h27M92 24l1.5 15M99 24v15M106 24l-1.5 15" stroke="#b07f3f" strokeWidth="1" />
      </>}
      sig={<DressedSig size={46}><Blossom x={46} y={21} r={9} color="#fbb6cc" /></DressedSig>}
    />
  );
}

/** 여름: 선글라스를 쓰고 파도를 탄다 */
export function SummerRide() {
  return (
    <Ride
      at="absolute bottom-[11px] left-[52px]"
      art={<>
        <path d="M3 52c24 5 82 5 111-6-6 13-28 18-56 18S11 61 3 52Z" fill="#ffd166" stroke="#e2a72e" {...EDGE} />
        <path d="M12 56.500c26 5 66 4.5 92-2.5" stroke="#ef7f6d" strokeWidth="2.6" strokeLinecap="round" />
        <Letter x={12} y={19} />
      </>}
      sig={<DressedSig size={48}>
        <path d="M20 29.500h10.500c.8 0 1.3.6 1.2 1.4-.4 3.4-2.5 5.3-5.5 5.300s-5.3-2-5.7-5.300M44 29.500H33.500c-.8 0-1.3.6-1.2 1.4.4 3.4 2.5 5.3 5.5 5.300s5.3-2 5.7-5.3" fill="#27303f" />
        <path d="M18.5 29.800h27" stroke="#27303f" strokeWidth="2.2" strokeLinecap="round" /><path d="M23 31.500l2 2.300M36 31.500l2 2.3" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round" />
      </DressedSig>}
    />
  );
}

/** 가을: 베레모를 쓰고 큰 잎을 타고 난다 */
export function AutumnRide() {
  return (
    <Ride
      at="absolute bottom-[13px] left-[50px]"
      art={<>
        <path d="M2 51c14-1 22-7 40-7 30 0 52 2 72 6-16 11-38 14-62 13-20-1-36-4-50-12Z" fill="#e8894a" stroke="#c4642c" {...EDGE} />
        <path d="M2 51c30 4 76 4 112-1M34 54l-8 5M54 54.500l-7 7M76 54l-5 7.500M96 52.500l-6 6.5" stroke="#c4642c" strokeWidth="1.5" strokeLinecap="round" />
        <Letter x={12} y={20} />
      </>}
      sig={<DressedSig size={48}>
        <path d="M15.5 23.500C14 16 23 11.5 33 12s17.5 5 16 11c-.5 2-2.5 2.5-4.5 1.8-8-2.8-17-2.6-24.5 0-2 .7-4 .5-4.5-1.300Z" fill="#a8553a" stroke="#7f3c27" {...EDGE} /><path d="M32.5 12c0-1.8.6-3 1.8-4" stroke="#7f3c27" strokeWidth="2" strokeLinecap="round" />
      </DressedSig>}
    />
  );
}
