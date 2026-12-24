"use client";

import { useEffect, useState } from "react";
import { bellCount, briefingItems } from "@/features/agent/briefing";
import { useMe } from "@/stores/data";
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

/** 종 아이콘의 숫자 */
export function useBellCount(): number {
  const { data } = useMe();
  const now = useApprovalClock(data?.approvals);
  return data ? bellCount(data.notifications, data.approvals, briefingItems(data, now).awaitingReview) : 0;
}

/** 지금 승인을 기다리는 결과물 수. 종 아이콘의 알림창과 휴대폰 전체 메뉴가 같이 쓴다. */
export function usePendingCount(): number {
  const { data } = useMe();
  const now = useApprovalClock(data?.approvals);
  return data ? briefingItems(data, now).awaitingReview.length : 0;
}
