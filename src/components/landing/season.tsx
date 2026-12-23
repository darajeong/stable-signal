"use client";
/**
 * 첫 화면의 계절 장식. 겨울 12~2월, 봄 3~5월, 여름 6~8월, 가을 9~11월(한국 날짜)에 맞춰 해마다 저절로 바뀐다.
 * 모두 장식이라 누를 수 없고 화면 낭독기에도 읽히지 않는다. 움직임을 줄인 기기에서는 날리지 않고 시그도 멈춰 있다.
 * 다른 계절 미리 보기: 주소 뒤에 ?season=spring|summer|autumn|winter
 */
import * as React from "react";
import { AutumnEdge, AutumnRide, Bubble, Crystal, Drifts, Leaf, Petal, SpringEdge, SpringRide, SummerEdge, SummerRide, WinterRide } from "@/components/landing/season-art";
import { seasonOf, type Season } from "@/lib/season";
import { cn } from "@/lib/utils";

const never = () => () => {};
const current = (): Season => {
  const asked = new URLSearchParams(window.location.search).get("season");
  return asked && asked in SEASONS ? asked as Season : seasonOf(Date.now());
};
/** 서버에서 미리 만든 화면에는 넣지 않고, 연 순간의 날짜로 정한다 */
const useSeason = () => React.useSyncExternalStore<Season | null>(never, current, () => null);

/** 날리는 것의 색(밝은 화면·어두운 화면)과 모양, 입력창 윗변, 시그. ride는 가면서 위아래로 움직이는 방식, behind는 시그가 윗변 장식 뒤로 지나가는지 */
const SEASONS: Record<Season, { colors: string[]; piece: (size: number, i: number, crystal: boolean) => React.ReactNode; rise?: boolean; Edge: React.FC; Ride: React.FC; ride: string; behind?: boolean }> = {
  winter: {
    colors: ["text-[#aab6f5] dark:text-white/50"],
    piece: (size, _, crystal) => crystal ? <Crystal size={size} /> : <span className="block rounded-full bg-current opacity-60" style={{ width: size, height: size }} />,
    Edge: Drifts, Ride: WinterRide, ride: "[--flat:-10px] sm:[--flat:0px] motion-safe:animate-[season-hill_16s_ease-in-out_infinite]",
  },
  spring: {
    colors: ["text-[#f9bdd0] dark:text-[#f3a9c1]/60", "text-[#fbd3df] dark:text-[#f9cfdc]/50", "text-[#f4a3bd] dark:text-[#ee9ab6]/60"],
    piece: (size) => <Petal size={size + 3} />,
    Edge: SpringEdge, Ride: SpringRide, ride: "motion-safe:animate-[season-pedal_1.2s_ease-in-out_infinite]",
  },
  summer: {
    colors: ["text-[#7cc8ee] dark:text-[#8fd4f5]/60", "text-[#9ad7f3] dark:text-[#b2e2f7]/50"],
    piece: (size) => <Bubble size={size + 3} />, rise: true,
    Edge: SummerEdge, Ride: SummerRide, behind: true, ride: "motion-safe:animate-[season-surf_3.200s_ease-in-out_infinite] motion-reduce:-translate-y-[7px]",
  },
  autumn: {
    colors: ["text-[#e58a4e] dark:text-[#e58a4e]/70", "text-[#ebbd4f] dark:text-[#ebbd4f]/70", "text-[#d9674a] dark:text-[#d9674a]/70"],
    piece: (size, i) => <Leaf size={size + 5} ginkgo={i % 3 === 1} />,
    Edge: AutumnEdge, Ride: AutumnRide, behind: true, ride: "motion-safe:animate-[season-float_4s_ease-in-out_infinite] motion-reduce:-translate-y-[8px]",
  },
};

// [가로 %, 크기 px, 지나가는 시간 s, 시작 s, 흔들림 px, 눈 결정 모양인지(겨울만)]
const PIECES: [number, number, number, number, number, boolean][] = [
  [3, 14, 17, -2, 26, true], [8, 6, 13, -9, 18, false], [13, 9, 20, -14, 30, false], [18, 17, 23, -5, 22, true], [24, 5, 12, -7, 16, false], [29, 8, 18, -16, 28, false],
  [35, 12, 21, -11, 20, true], [41, 5, 14, -3, 18, false], [47, 7, 19, -8, 26, false], [53, 13, 24, -19, 24, true], [58, 6, 15, -12, 16, false], [64, 9, 18, -1, 30, false],
  [6, 10, 22, -18, 24, false], [21, 11, 19, -10, 26, true], [38, 6, 16, -13, 20, false], [50, 10, 17, -15, 22, false], [61, 16, 22, -9, 24, true], [71, 8, 14, -11, 20, false], [82, 12, 18, -7, 26, true], [95, 15, 21, -3, 18, true],
  [69, 5, 13, -6, 18, false], [74, 15, 22, -17, 24, true], [79, 7, 16, -10, 22, false], [84, 10, 20, -4, 28, false], [89, 18, 25, -13, 20, true], [93, 6, 14, -8, 18, false], [97, 9, 19, -15, 24, false],
];

/** 화면에 날리는 것: 눈, 꽃잎, 물방울(여름은 아래에서 위로), 낙엽 */
export function SeasonSky() {
  const season = useSeason();
  if (!season) return null;
  const { colors, piece, rise } = SEASONS[season];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      <style>{`@keyframes season-fall{from{transform:translate3d(0,-6vh,0)}to{transform:translate3d(0,112vh,0)}}@keyframes season-sway{from{transform:translateX(calc(var(--sway)*-1)) rotate(-25deg)}to{transform:translateX(var(--sway)) rotate(25deg)}}`}</style>
      {PIECES.map(([x, size, time, delay, sway, crystal], i) => (
        <span key={i} className={cn("absolute top-0", i % 2 === 1 && "hidden sm:block")} style={{ left: `${x}%`, animation: `season-fall ${time}s linear ${delay}s infinite ${rise ? "reverse" : "normal"}` }}>
          <span className={cn("block", colors[i % colors.length])} style={{ "--sway": `${sway}px`, animation: `season-sway ${time / 4}s ease-in-out ${delay}s infinite alternate` } as React.CSSProperties}>
            {piece(size, i, crystal)}
          </span>
        </span>
      ))}
    </div>
  );
}

/** 입력창(children)을 감싸는 계절 장식. 시그는 왼쪽에서 오른쪽으로 간다 */
export function SeasonWindow({ children }: { children: React.ReactNode }) {
  const season = useSeason();
  const s = season && SEASONS[season];
  return (
    <div className="relative [--winter-wood:#a16207] [--winter-edge:#d3dafc] [--winter-shade:#d9e1ff] [--winter-snow:#fff] dark:[--winter-wood:#d29a45] dark:[--winter-edge:#aab3ea] dark:[--winter-shade:#a9b4ee] dark:[--winter-snow:#f3f5ff]">
      {children}
      {s && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0">
          {/* 겨울 썰매는 쌓인 눈을 하나씩 넘는다 (휴대폰은 눈이 이어져 있어 계속 눈 위). 봄 자전거는 꽃 앞으로, 여름과 가을은 물결과 낙엽 뒤로 지나간다 */}
          <style>{`@keyframes season-ride{0%{transform:translateX(-4%);opacity:0}6%,94%{opacity:1}100%{transform:translateX(86%);opacity:0}}@keyframes season-hill{0%,20%{transform:translateY(-11px)}26%{transform:translateY(-6px) rotate(6deg)}32%,46%{transform:translateY(var(--flat))}50%{transform:translateY(-6px) rotate(-5deg)}55%{transform:translateY(-9px)}61%{transform:translateY(-5px) rotate(5deg)}67%,83%{transform:translateY(var(--flat))}89%{transform:translateY(-7px) rotate(-5deg)}96%,100%{transform:translateY(-11px)}}@keyframes season-pedal{50%{transform:translateY(-1.500px)}}@keyframes season-surf{0%,100%{transform:translateY(-4px) rotate(3deg)}50%{transform:translateY(-10px) rotate(-5deg)}}@keyframes season-float{0%,100%{transform:translateY(-5px) rotate(-3deg)}50%{transform:translateY(-11px) rotate(3deg)}}`}</style>
          {!s.behind && <s.Edge />}
          <div className="absolute inset-x-0 -top-[62px] motion-safe:animate-[season-ride_16s_linear_infinite] motion-reduce:translate-x-[62%]">
            <div className={cn("w-[80px] origin-bottom", s.ride)}><s.Ride /></div>
          </div>
          {s.behind && <s.Edge />}
        </div>
      )}
    </div>
  );
}
