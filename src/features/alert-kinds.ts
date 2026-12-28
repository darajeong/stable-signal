/**
 * 저절로 오는 슬랙 알림의 종류와, 사용자가 고른 켜고 끄기 (환경설정 › 알림).
 * 문구와 보내는 때는 서버가 정한다 (backend/app/notify.py, daily.py).
 */
import type { Settings } from "@/stores/data";

export type AlertKind = "new" | "retry" | "change" | "deadline" | "eve" | "passed" | "ready";
export type AlertDay = 0 | 1 | 3 | 7;
export interface AutoAlertChoice { off: AlertKind[]; days: AlertDay[] }

/** 공고를 찾고, 지원하고, 면접을 보는 순서로 놓는다. mine: 내 슬랙으로 받을 때 더해지는 것 */
export const ALERT_KINDS: { id: AlertKind; label: string; desc: string; mine?: string }[] = [
  { id: "new", label: "새 공고", desc: "희망 직무와 경력 연수에 맞는 실제 공고를 하루 한 건 골라 알려요." },
  { id: "change", label: "공고 변경", desc: "시그에게 맡긴 공고나 메일로 온 관심 공고가 바뀌면 무엇이 달라졌는지 알려요." },
  { id: "ready", label: "지원 준비 완료", desc: "새 공고에 맞춘 지원서 수정안을 승인하면 바로 알려요." },
  { id: "deadline", label: "마감 임박", desc: "지원 준비 중인 공고의 마감을 알려요.", mine: "메일로 온 관심 공고의 마감도 알려요." },
  { id: "passed", label: "서류 합격", desc: "지원 상태를 서류 합격으로 바꾸면 바로 알려요." },
  { id: "eve", label: "면접 전날", desc: "캘린더에 넣은 면접 하루 전 아침에 알려요." },
  { id: "retry", label: "재도전", desc: "떨어졌던 회사에 새 공고가 나오면 재도전 전략과 함께 알려요." },
];
export const ALERT_DAYS: { id: AlertDay; label: string }[] = [{ id: 7, label: "7일 전" }, { id: 3, label: "3일 전" }, { id: 1, label: "1일 전" }, { id: 0, label: "당일" }];

/** 고른 적이 없으면 예전 설정(검토할 작업, 마감 일정 알림)을 이어받는다 */
export function autoAlerts(settings: Pick<Settings, "notifications" | "autoAlerts">): AutoAlertChoice {
  if (settings.autoAlerts) return settings.autoAlerts;
  const { action, schedule } = settings.notifications;
  return { off: [...(action ? [] : ["new", "retry", "change"] as const), ...(schedule ? [] : ["deadline", "eve"] as const)], days: [3, 1, 0] };
}
export const alertOn = (settings: Pick<Settings, "notifications" | "autoAlerts">, kind: AlertKind) => !autoAlerts(settings).off.includes(kind);

export function switchKind(choice: AutoAlertChoice, kind: AlertKind, on: boolean): AutoAlertChoice {
  const off = choice.off.filter((k) => k !== kind);
  return { ...choice, off: on ? off : [...off, kind] };
}
/** 하나는 남긴다. 모두 빼고 싶으면 '마감 임박'을 끄면 된다 */
export function switchDay(choice: AutoAlertChoice, day: AlertDay): AutoAlertChoice {
  const days = choice.days.includes(day) ? choice.days.filter((d) => d !== day) : [...choice.days, day].sort((a, b) => b - a);
  return days.length ? { ...choice, days } : choice;
}
/** 사이트 알림은 '며칠 이내'로 센다. 고른 날 가운데 가장 이른 날을 쓰고, 당일만 골랐으면 하루 이내로 본다 */
export const siteDeadlineDays = (days: AlertDay[]): 1 | 3 | 7 => (Math.max(1, ...days) as 1 | 3 | 7);
