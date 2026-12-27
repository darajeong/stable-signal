"use client";
import * as React from "react";
import { seasonOf, type Season } from "@/lib/season";

const never = () => () => {};
const isSeason = (x: string | null): x is Season => x === "spring" || x === "summer" || x === "autumn" || x === "winter";
/** 다른 계절 미리 보기: 주소 뒤에 ?season=spring|summer|autumn|winter */
const current = (): Season => {
  const asked = new URLSearchParams(window.location.search).get("season");
  return isSeason(asked) ? asked : seasonOf(Date.now());
};

/** 지금 계절(한국 날짜). 서버에서 미리 만든 화면에는 넣지 않고, 연 순간의 날짜로 정한다 */
export const useSeason = () => React.useSyncExternalStore<Season | null>(never, current, () => null);
