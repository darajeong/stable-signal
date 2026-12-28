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

/** ask가 false면 내 슬랙으로 받는 사람 것만 묻는다. 종의 빨간 숫자에 쓰려고 화면을 보고 있는 동안 5분마다 다시 본다(12/28 다라) */
export function useSentAlerts(askAll = true) {
  const { to, on } = useAlertWay(), account = useAccountId(), ask = askAll || to === "mine";
  // 고른 공고와 예약한 알림은 '슬랙으로 받기'를 꺼도 오므로, 슬랙이 연결돼 있으면 불러온다
  const shown = to === "mine" || on;
  const { data, isError, refetch } = useQuery({ queryKey: ["sent-alerts", account, to], queryFn: readAlerts, enabled: shown && ask, retry: false, staleTime: 60_000, refetchInterval: to === "mine" ? 5 * 60_000 : false, refetchOnWindowFocus: true });
  return { to, on, shown, rows: data?.alerts, slack: data?.slack, failed: isError, loading: shown && ask && !data && !isError, reload: async () => (await refetch()).data?.alerts ?? [] };
}

export type News = { at: string; site: Notification; sent?: undefined } | { at: string; sent: AlertRow; site?: undefined };
/** 예약한 알림은 같은 시각에 사이트와 슬랙에 둘 다 온다 */
const twice = (a: AlertRow, site: readonly Notification[]) => a.kind === "reminder" && site.some((n) => n.kind === "일정" && Date.parse(n.at) === Date.parse(a.created_at));

/** 아직 보지 않은 슬랙 소식. 종의 빨간 숫자에 더한다. 화면에서 직접 눌러 보낸 것(서류 합격, 지원 준비 완료)은 세지 않는다. 한 번도 본 적이 없으면 하루 안의 것만 센다 */
export function freshAlerts(rows: readonly AlertRow[] = [], seenAt?: string, site: readonly Notification[] = [], now = Date.now()): AlertRow[] {
  const from = seenAt ? Date.parse(seenAt) : now - 86_400_000;
  return rows.filter((a) => a.status === "보냄" && a.kind !== "passed" && a.kind !== "ready" && Date.parse(a.created_at) > from && !twice(a, site));
}
/** 여기까지 봤다고 적어 둘 때. 지난번보다 새 소식이 없으면 undefined */
export function newestAlert(rows: readonly AlertRow[] = [], seenAt?: string): string | undefined {
  const last = rows.map((a) => a.created_at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  return last && (!seenAt || Date.parse(last) > Date.parse(seenAt)) ? last : undefined;
}

/** 종에 보일 소식: 사이트 알림과 슬랙으로 보낸 알림을 최신순으로 섞는다. 둘 다로 온 예약 알림은 한 번만 */
export const newsOf = (site: readonly Notification[], sent: readonly AlertRow[] = [], max = 20): News[] =>
  [...site.map((n): News => ({ at: n.at, site: n })), ...sent.filter((a) => !twice(a, site)).map((a): News => ({ at: a.created_at, sent: a }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, max);
