"use client";
/**
 * 크리스마스 주간의 첫 화면 장식. 눈이 내리고, 입력창 위에 눈이 쌓이고, 시그가 논다.
 * 모두 장식이라 누를 수 없고 화면 낭독기에도 읽히지 않는다. 움직임을 줄인 기기에서는 눈이 내리지 않는다.
 */
import * as React from "react";
import { Sig } from "@/components/brand/sig";
import { cn } from "@/lib/utils";

const UNTIL = Date.parse("2027-01-01T00:00:00+09:00"); // 이때부터는 저절로 사라진다
const never = () => () => {};
/** 서버에서 미리 만든 화면에는 넣지 않고, 연 사람의 오늘 날짜로 정한다 */
const useWinter = () => React.useSyncExternalStore(never, () => Date.now() < UNTIL, () => false);

// [가로 %, 크기 px, 내리는 시간 s, 시작 s, 흔들림 px, 결정 모양인지]
const FLAKES: [number, number, number, number, number, boolean][] = [
  [3, 14, 17, -2, 26, true], [8, 6, 13, -9, 18, false], [13, 9, 20, -14, 30, false], [18, 17, 23, -5, 22, true], [24, 5, 12, -7, 16, false], [29, 8, 18, -16, 28, false],
  [35, 12, 21, -11, 20, true], [41, 5, 14, -3, 18, false], [47, 7, 19, -8, 26, false], [53, 13, 24, -19, 24, true], [58, 6, 15, -12, 16, false], [64, 9, 18, -1, 30, false],
  [6, 10, 22, -18, 24, false], [21, 11, 19, -10, 26, true], [38, 6, 16, -13, 20, false], [50, 10, 17, -15, 22, false], [61, 16, 22, -9, 24, true], [71, 8, 14, -11, 20, false], [82, 12, 18, -7, 26, true], [95, 15, 21, -3, 18, true],
  [69, 5, 13, -6, 18, false], [74, 15, 22, -17, 24, true], [79, 7, 16, -10, 22, false], [84, 10, 20, -4, 28, false], [89, 18, 25, -13, 20, true], [93, 6, 14, -8, 18, false], [97, 9, 19, -15, 24, false],
];

export function WinterSnow() {
  if (!useWinter()) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      <style>{`@keyframes winter-fall{from{transform:translate3d(0,-6vh,0)}to{transform:translate3d(0,112vh,0)}}@keyframes winter-sway{from{transform:translateX(calc(var(--sway)*-1)) rotate(-25deg)}to{transform:translateX(var(--sway)) rotate(25deg)}}`}</style>
      {FLAKES.map(([x, size, fall, delay, sway, crystal], i) => (
        <span key={i} className={cn("absolute top-0", i % 2 === 1 && "hidden sm:block")} style={{ left: `${x}%`, animation: `winter-fall ${fall}s linear ${delay}s infinite` }}>
          <span className="block text-[#aab6f5] dark:text-white/50" style={{ "--sway": `${sway}px`, animation: `winter-sway ${fall / 4}s ease-in-out ${delay}s infinite alternate` } as React.CSSProperties}>
            {crystal ? <Crystal size={size} /> : <span className="block rounded-full bg-current opacity-60" style={{ width: size, height: size }} />}
          </span>
        </span>
      ))}
    </div>
  );
}

function Crystal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a} 12 12)`} d="M12 2v20M9 4.5l3 2.5 3-2.5M9 19.5l3-2.5 3 2.5" />)}
    </svg>
  );
}

const snow = { fill: "url(#winter-snow)", stroke: "var(--winter-edge)", strokeWidth: 1, strokeLinejoin: "round" as const };

/** 입력창 윗변에 쌓인 눈. 모서리(28px)를 따라 흘러내린다 */
function Drifts() {
  return (
    <>
      <svg width="0" height="0" className="absolute"><defs><linearGradient id="winter-snow" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stopColor="var(--winter-snow)" /><stop offset="1" stopColor="var(--winter-shade)" /></linearGradient></defs></svg>
      <svg className="absolute -top-[21px] -left-[9px] w-[200px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.10)]" viewBox="0 0 200 48" fill="none">
        <path {...snow} d="M10 42C7 29 18 13 40 12c12-8 31-6 43-1 15-8 42-7 57 1 15-4 33 1 46 9 5 3 2 7-4 6-11-2-19 4-30 1-12-4-22 5-34 1-15-4-24 6-37 2-13-4-22 2-34 0-13-1-22 4-27 12-2 4-9 4-10-1Z" />
      </svg>
      <svg className="absolute -top-[13px] left-[42%] hidden w-[130px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.10)] sm:block" viewBox="0 0 130 28" fill="none">
        <path {...snow} d="M4 16C14 9 27 11 36 7c13-6 32-5 43 0 15-3 33 1 46 8 5 3 1 6-5 5-11-1-17 4-28 1-10-3-18 4-30 1-11-3-21 2-31-1-10-2-19 1-26-1-4-1-4-3-1-4Z" />
      </svg>
      <svg className="absolute -top-[19px] -right-[8px] w-[150px] drop-shadow-[0_2px_2px_rgba(79,70,229,0.10)] sm:w-[190px]" viewBox="0 0 190 46" fill="none">
        <path {...snow} d="M179 41c5-13-6-27-27-29-13-8-30-7-42-1-17-7-40-4-55 3-16-2-32 1-44 7-5 3-2 6 4 6 12-1 19 3 31 0 13-3 21 4 34 1 13-4 24 4 37 1 14-4 23 1 32 1 11 0 18 4 21 11 2 5 7 5 9 0Z" />
      </svg>
    </>
  );
}

/** 목도리를 두르고 머리에 눈이 쌓인 시그 */
function WinterSig({ size }: { size: number }) {
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <Sig size={size} mood="cheer" />
      <svg className="absolute inset-0 overflow-visible" width={size} height={size} viewBox="0 0 64 64" fill="none">
        <path {...snow} strokeWidth={1.1} d="M18.5 23.5C19 17.5 25 14.5 31 15.2c7-1.2 14 2 14.7 8 .3 2.4-2.4 2.8-3.9 1.3-1.8-1.7-3.8.9-6 0-2-.9-3.7 1.2-5.8.2-2-.9-3.7 1.1-5.8.4-1.9-.7-5.9 1.7-5.7-1.6Z" />
        <path d="M40 48.5c3 4.5 3.5 9.5 2.6 15.5l6.9.8c1-6.6.3-12.3-3.2-17.8Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M43.3 58.5l6.7.6" stroke="#fff" strokeWidth="1.8" />
        <path d="M13.7 44.2C22 51 42 51 50.3 44.2c1.8 1.7 1.7 4.6.2 6.2C41 57.6 23 57.6 13.5 50.4c-1.5-1.6-1.6-4.5.2-6.2Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M22.5 48.7l-1.3 5.5M32 50v5.7M41.5 48.7l1.3 5.5" stroke="#fff" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

/** 합격 편지를 싣고 가는 시그 */
function Sled() {
  return (
    <span className="relative flex w-[118px] origin-bottom-left scale-[.54] sm:scale-[.68] items-end">
      <svg width="118" height="66" viewBox="0 0 118 66" fill="none" className="overflow-visible">
        <path d="M16 50h70M28 50v9M74 50v9M8 60h84c10 0 15-5 15-12" stroke="var(--winter-wood)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="rotate(-5 32 34)">
          <rect x="12" y="20" width="42" height="28" rx="4" fill="var(--surface)" stroke="var(--primary)" strokeWidth="2" />
          <path d="M13 23l20 14 20-14" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="33" cy="36.5" r="6.5" fill="#ef5f6b" />
          <path d="M30 36.5l2.3 2.3 4-4.3" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      <span className="absolute bottom-[14px] left-[50px]"><WinterSig size={48} /></span>
    </span>
  );
}

/** 입력창(children)을 감싸는 겨울 장식 */
export function WinterWindow({ children }: { children: React.ReactNode }) {
  const winter = useWinter();
  return (
    <div className="relative [--winter-wood:#a16207] [--winter-edge:#d3dafc] [--winter-shade:#d9e1ff] [--winter-snow:#fff] dark:[--winter-wood:#d29a45] dark:[--winter-edge:#aab3ea] dark:[--winter-shade:#a9b4ee] dark:[--winter-snow:#f3f5ff]">
      {children}
      {winter && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0">
          {/* 썰매는 왼쪽에서 오른쪽으로 가면서 쌓인 눈을 하나씩 넘는다 (휴대폰은 눈이 이어져 있어 계속 눈 위) */}
          <style>{`@keyframes winter-sled{0%{transform:translateX(-4%);opacity:0}6%,94%{opacity:1}100%{transform:translateX(86%);opacity:0}}@keyframes winter-hill{0%,20%{transform:translateY(-11px)}26%{transform:translateY(-6px) rotate(6deg)}32%,46%{transform:translateY(var(--flat))}50%{transform:translateY(-6px) rotate(-5deg)}55%{transform:translateY(-9px)}61%{transform:translateY(-5px) rotate(5deg)}67%,83%{transform:translateY(var(--flat))}89%{transform:translateY(-7px) rotate(-5deg)}96%,100%{transform:translateY(-11px)}}`}</style>
          <Drifts />
          <div className="absolute inset-x-0 -top-[62px] motion-safe:animate-[winter-sled_16s_linear_infinite] motion-reduce:translate-x-[62%]">
            <div className="w-[80px] origin-bottom [--flat:-10px] motion-safe:animate-[winter-hill_16s_ease-in-out_infinite] sm:[--flat:0px]"><Sled /></div>
          </div>
        </div>
      )}
    </div>
  );
}
