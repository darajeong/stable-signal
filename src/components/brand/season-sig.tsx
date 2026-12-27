"use client";
/** 계절 소품을 걸친 시그. 로고 자리(logo.tsx)와 첫 화면의 탈것(landing/season-art.tsx)이 같이 쓴다 */
import * as React from "react";
import { Sig, type SigMood } from "@/components/brand/sig";
import type { Season } from "@/lib/season";
import { useSeason } from "@/lib/use-season";
import { cn } from "@/lib/utils";

const EDGE = { strokeWidth: 1.1, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

/** 다섯 잎 꽃 한 송이 (중심 x, y) */
export function Blossom({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} transform={`rotate(${a})`} cy="-5.6" rx="4.3" ry="5.2" fill={color} stroke="#ec8fb0" strokeWidth=".7" />)}
      <circle r="2.7" fill="#fbbf24" />
    </g>
  );
}

/** 시그와 같은 64x64 자리에 그린다. snow: 겨울 모자의 눈 색, snowEdge: 그 테두리 */
function Wear({ season, snow, snowEdge }: { season: Season; snow: string; snowEdge: string }) {
  if (season === "winter") return (
    <>
      <path fill={snow} stroke={snowEdge} strokeWidth={1.1} strokeLinejoin="round" d="M18.5 23.5C19 17.5 25 14.5 31 15.2c7-1.2 14 2 14.7 8 .3 2.4-2.4 2.8-3.9 1.3-1.8-1.7-3.8.9-6 0-2-.9-3.7 1.2-5.8.2-2-.9-3.7 1.1-5.8.4-1.9-.7-5.9 1.7-5.7-1.6Z" />
      <path d="M40 48.5c3 4.5 3.5 9.5 2.6 15.5l6.9.8c1-6.6.3-12.3-3.2-17.8Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M43.3 58.5l6.7.6" stroke="#fff" strokeWidth="1.8" />
      <path d="M13.7 44.2C22 51 42 51 50.3 44.2c1.8 1.7 1.7 4.6.2 6.2C41 57.6 23 57.6 13.5 50.4c-1.5-1.6-1.6-4.5.2-6.2Z" fill="#ef5f6b" stroke="#c93f4e" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M22.5 48.7l-1.3 5.5M32 50v5.7M41.5 48.7l1.3 5.5" stroke="#fff" strokeWidth="1.8" />
    </>
  );
  if (season === "spring") return <Blossom x={46} y={21} r={9} color="#fbb6cc" />;
  if (season === "summer") return (
    <>
      <path d="M20 29.500h10.500c.8 0 1.3.6 1.2 1.4-.4 3.4-2.5 5.3-5.5 5.300s-5.3-2-5.7-5.300M44 29.500H33.500c-.8 0-1.3.6-1.2 1.4.4 3.4 2.5 5.3 5.5 5.300s5.3-2 5.7-5.3" fill="#27303f" />
      <path d="M18.5 29.800h27" stroke="#27303f" strokeWidth="2.2" strokeLinecap="round" /><path d="M23 31.500l2 2.300M36 31.500l2 2.3" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round" />
    </>
  );
  return (
    <>
      <path d="M15.5 23.500C14 16 23 11.5 33 12s17.5 5 16 11c-.5 2-2.5 2.5-4.5 1.8-8-2.8-17-2.6-24.5 0-2 .7-4 .5-4.5-1.300Z" fill="#a8553a" stroke="#7f3c27" {...EDGE} /><path d="M32.5 12c0-1.8.6-3 1.8-4" stroke="#7f3c27" strokeWidth="2" strokeLinecap="round" />
    </>
  );
}

export function DressedSig({ season, size, mood = "cheer", snow = "url(#winter-snow)", snowEdge = "var(--winter-edge)" }: { season: Season | null; size: number; mood?: SigMood; snow?: string; snowEdge?: string }) {
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <Sig size={size} mood={mood} />
      {season && <svg className="absolute inset-0 overflow-visible" width={size} height={size} viewBox="0 0 64 64" fill="none"><Wear season={season} snow={snow} snowEdge={snowEdge} /></svg>}
    </span>
  );
}

/**
 * 로고 자리의 시그. 겨울 목도리, 봄 꽃, 여름 선글라스, 가을 베레모로 계절마다 저절로 갈아입고, 그 자리에서 살짝 흔들린다.
 * 움직임을 줄인 기기에서는 멈춰 있다. 그림 둘레의 빈 곳만큼 크게 그려 size 칸을 채운다.
 */
export function SeasonSig({ size, className }: { size: number; className?: string }) {
  const season = useSeason(), drawn = Math.round(size * 1.28);
  return (
    <span aria-hidden className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <style>{`@keyframes season-sig-sway{0%,100%{transform:translateY(.5px) rotate(-5deg)}50%{transform:translateY(-1px) rotate(5deg)}}`}</style>
      <span className="absolute origin-bottom motion-safe:animate-[season-sig-sway_3.200s_ease-in-out_infinite]">
        <DressedSig season={season} size={drawn} mood="happy" snow="#fff" snowEdge="#9aa7ea" />
      </span>
    </span>
  );
}
