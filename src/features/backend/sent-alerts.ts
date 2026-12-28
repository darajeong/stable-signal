"use client";
/** 슬랙으로 보낸 알림. 종 버튼과 받은 알림 페이지가 같은 목록을 쓴다 */
import { useQuery } from "@tanstack/react-query";
import { ALERT_KINDS } from "@/features/alert-kinds";
import type { Notification } from "@/types";
import { useAlertWay } from "./alert-way";
import { readAlerts, type AlertRow } from "./alerts";
import { useAccountId } from "./use-backend";

/** 무엇을 알린 것인지. 환경설정 › 알림의 이름과 같게 부른다 */
const NAMES: Partial<Record<AlertRow["kind"], string>> = { ...Object.fromEntries(ALERT_KINDS.map((k) => [k.id, k.label])), mail: "공고 소식", pick: "메일에서 고른 공고", apply: "지원 결과·면접 메일", reminder: "예약한 알림" };
export const alertName = (row: AlertRow) => NAMES[row.kind];

/** ask가 false면 서버에 묻지 않는다. 종은 눌렀을 때만 물어서, 화면을 열 때마다 자는 서버를 깨우지 않는다 */
export function useSentAlerts(ask = true) {
  const { to, on } = useAlertWay(), account = useAccountId();
  // 고른 공고와 예약한 알림은 '슬랙으로 받기'를 꺼도 오므로, 슬랙이 연결돼 있으면 불러온다
  const shown = to === "mine" || on;
  const { data, isError, refetch } = useQuery({ queryKey: ["sent-alerts", account, to], queryFn: readAlerts, enabled: shown && ask, retry: false, staleTime: 60_000 });
  return { to, on, shown, rows: data?.alerts, slack: data?.slack, failed: isError, loading: shown && ask && !data && !isError, reload: async () => (await refetch()).data?.alerts ?? [] };
}

export type News = { at: string; site: Notification; sent?: undefined } | { at: string; sent: AlertRow; site?: undefined };
/** 예약한 알림은 같은 시각에 사이트와 슬랙에 둘 다 온다 */
const twice = (a: AlertRow, site: readonly Notification[]) => a.kind === "reminder" && site.some((n) => n.kind === "일정" && Date.parse(n.at) === Date.parse(a.created_at));

/** 종에 보일 소식: 사이트 알림과 슬랙으로 보낸 알림을 최신순으로 섞는다. 둘 다로 온 예약 알림은 한 번만 */
export const newsOf = (site: readonly Notification[], sent: readonly AlertRow[] = [], max = 20): News[] =>
  [...site.map((n): News => ({ at: n.at, site: n })), ...sent.filter((a) => !twice(a, site)).map((a): News => ({ at: a.created_at, sent: a }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, max);
