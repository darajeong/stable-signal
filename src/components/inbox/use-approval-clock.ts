"use client";

import { useEffect, useState } from "react";
import type { ApprovalRequest } from "@/types";

/** 만료 경계에서 집계와 목록을 다시 계산한다. 탭으로 복귀할 때도 시계를 갱신한다. */
export function useApprovalClock(approvals?: readonly ApprovalRequest[]) {
  const [tick, setTick] = useState(0);
  const now = Date.now();
  const nextExpiry = approvals?.reduce((nearest, approval) => {
    if (approval.status !== "대기" && approval.status !== "나중에") return nearest;
    const expires = Date.parse(approval.expiresAt);
    return expires > now ? Math.min(nearest, expires) : nearest;
  }, Infinity);

  useEffect(() => {
    const refresh = () => setTick(value => value + 1);
    window.addEventListener("focus", refresh);
    const timer = nextExpiry !== undefined && Number.isFinite(nextExpiry)
      ? window.setTimeout(refresh, Math.min(2_147_483_647, Math.max(0, nextExpiry - Date.now()) + 10))
      : undefined;
    return () => {
      window.removeEventListener("focus", refresh);
      window.clearTimeout(timer);
    };
  }, [nextExpiry, tick]);
  return now;
}
