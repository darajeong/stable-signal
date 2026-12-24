"use client";
/**
 * 매일 아침 스스로 오는 슬랙 알림 (backend/app/daily.py).
 * 지원 현황과 일정은 이 브라우저에만 있어서, 팀 시연 키가 있는 브라우저만 알림에 필요한 것(이름, 희망 직무, 마감일, 면접일, 지난 지원 사유)을 서버에 맡긴다.
 * 키가 없는 일반 방문자는 아무것도 보내지 않는다.
 */
import * as React from "react";
import { toast } from "sonner";
import type { ApprovalRequest, Application } from "@/types";
import { useData, useMe, type UserData } from "@/stores/data";
import { alertOn, autoAlerts, type AlertDay, type AlertKind } from "@/features/alert-kinds";
import { co, job as getJob } from "@/lib/lookup";
import { seoulDay } from "@/lib/schedule";
import { acceptsNewSubmission } from "@/features/application-status";
import { ACCOUNT_KEY, api, demoKey, hasDemoKey, wakeBackend } from "./client";

const ID_KEY = "ss-alert-id";
const OFF_KEY = "ss-alert-off";
const SAVED_KEY = "ss-alert-saved";
const ENDED = new Set(["최종 합격", "처우 협의", "입사 확정", "불합격", "지원 철회"]);

export interface AlertItem { company: string; title: string; date: string }
export interface AlertWatch {
  name: string; roles: string[]; years: number;
  /** 공고 목록을 볼지. 새 공고와 재도전을 둘 다 끄면 false */
  jobs: boolean; new: boolean; retry: boolean;
  /** 마감 며칠 전에 알릴지 */
  days: AlertDay[];
  deadlines: AlertItem[]; interviews: AlertItem[]; past: { company: string; title: string; reason: string }[];
}
export interface AlertRow {
  id: string; kind: AlertKind; text: string; status: string; created_at: string;
  detail: { title?: string; url?: string; strategy?: { summary: string; reason: string; points: { quote: string; prepare: string }[] } };
}

/** 서버에 맡길 것만 고른다. 경력기술서, 프로젝트, 메모는 넣지 않는다. */
export function alertWatch(d: Pick<UserData, "applications" | "calendar" | "profile" | "settings">, name: string, today = seoulDay()): AlertWatch {
  const on = (kind: AlertKind) => alertOn(d.settings, kind);
  const titleOf = (a: Application) => (getJob(a.jobId)?.title ?? "").slice(0, 200);
  const known = d.applications.filter((a) => co(a.companyId));
  return {
    name, roles: d.profile.desiredRoles.map((r) => r.slice(0, 100)).slice(0, 20), years: Math.min(60, Math.max(0, Math.floor(d.profile.totalYears || 0))),
    jobs: on("new") || on("retry"), new: on("new"), retry: on("retry"), days: autoAlerts(d.settings).days,
    deadlines: !on("deadline") ? [] : known.filter((a) => a.stage === "지원 준비" && seoulDay(a.deadline) >= today)
      .map((a) => ({ company: co(a.companyId).name, title: titleOf(a), date: seoulDay(a.deadline) })).slice(0, 100),
    interviews: !on("eve") ? [] : d.calendar.filter((c) => c.kind === "면접" && seoulDay(c.date) >= today).flatMap((c) => {
      const app = d.applications.find((a) => a.id === c.applicationId);
      if (app && ENDED.has(app.stage)) return [];
      // 지원 건과 이어지지 않은 일정은 제목으로 부른다: '카카오 1차 면접' → '카카오 1차'
      const company = (app && co(app.companyId)?.name) || c.title.replace(/\s*면접\s*$/, "").trim();
      return company ? [{ company: company.slice(0, 100), title: c.title.slice(0, 200), date: seoulDay(c.date) }] : [];
    }).slice(0, 100),
    past: known.filter((a) => (a.stage === "불합격" || a.stage === "지원 철회") && a.outcome?.reason?.trim())
      .map((a) => ({ company: co(a.companyId).name, title: titleOf(a), reason: a.outcome!.reason!.trim().slice(0, 1000) })).slice(0, 30),
  };
}

const headers = (key: string) => ({ "x-demo-key": key });
function alertId() {
  const saved = window.localStorage.getItem(ID_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  window.localStorage.setItem(ID_KEY, id);
  return id;
}
/** 예제 사용자는 이름(성 빼고), 로그인한 사람은 이름을 넣지 않는다 */
const callName = (fullName: string) => (window.localStorage.getItem(ACCOUNT_KEY) ? "" : fullName.slice(1));

export const alertsOn = () => hasDemoKey() && !window.localStorage.getItem(OFF_KEY);

async function save(watch: AlertWatch, check: boolean) {
  await wakeBackend();
  await api("alerts/watch", { method: "POST", body: { id: alertId(), watch, check }, headers: headers(demoKey()!) });
  window.localStorage.setItem(SAVED_KEY, `${seoulDay()}${JSON.stringify(watch)}`);
}

/** 바뀐 것이 있거나 오늘 처음 열었으면 서버에 맡긴 정보를 새로 고친다 */
export function useAlertSync() {
  const { user, data: d } = useMe();
  React.useEffect(() => {
    if (!d || !alertsOn()) return;
    const timer = setTimeout(() => {
      const watch = alertWatch(d, callName(user.name));
      if (window.localStorage.getItem(SAVED_KEY) !== `${seoulDay()}${JSON.stringify(watch)}`) void save(watch, false).catch(() => undefined);
    }, 3000);
    return () => clearTimeout(timer);
  }, [d, user.name]);
}

const current = () => {
  const s = useData.getState();
  return s.byUser[s.currentUserId];
};

/** '지금 확인하기' */
export const checkAlerts = (fullName: string) => save(alertWatch(current(), callName(fullName)), true);

/** 서버에 맡긴 알림 정보를 지운다. 알림을 끄는 것은 아니라서, 화면이 데모 사용자로 돌아가면 데모 자료로 다시 맡긴다 */
export async function dropAlertWatch() {
  await wakeBackend();
  await api(`alerts/watch/${alertId()}`, { method: "DELETE", headers: headers(demoKey()!) });
}

export async function setAlerts(on: boolean, fullName: string) {
  if (on) {
    window.localStorage.removeItem(OFF_KEY);
    return save(alertWatch(current(), callName(fullName)), false);
  }
  await dropAlertWatch();
  window.localStorage.setItem(OFF_KEY, "1");
  window.localStorage.removeItem(SAVED_KEY);
}

export async function readAlerts() {
  await wakeBackend();
  return api<{ slack: boolean; alerts: AlertRow[] }>(`alerts?id=${alertId()}`, { headers: headers(demoKey()!) });
}

async function tellNow(kind: "passed" | "ready", companyId: string, target: string, fullName: string) {
  const company = co(companyId)?.name;
  if (!company || !alertsOn() || !alertOn(current().settings, kind)) return;
  try {
    await wakeBackend();
    const ref = `${current()?.workspaceId ?? ""}:${target}`.slice(0, 200); // 초기화하면 새 작업 공간이라 다시 알린다
    const { slack } = await api<{ slack: string | null }>("alerts/now", {
      method: "POST", body: { id: alertId(), name: callName(fullName), kind, company, ref }, headers: headers(demoKey()!),
    });
    if (slack === "보냄") toast("슬랙으로도 알렸어요.");
    else if (slack) toast.error(`슬랙 알림을 ${slack}`);
  } catch {
    toast.error("슬랙 알림을 보내지 못했어요.");
  }
}

/** 서류 합격으로 바꿔 면접 준비 자료가 만들어졌을 때 */
export const tellPassed = (app: Pick<Application, "id" | "companyId">, fullName: string) => tellNow("passed", app.companyId, app.id, fullName);

/** 아직 내지 않은 공고의 지원서 수정안을 승인했을 때 */
export function tellReady(a: Pick<ApprovalRequest, "id" | "kind" | "companyId" | "jobId">, fullName: string) {
  const app = current()?.applications.find((x) => x.jobId === a.jobId);
  if (a.kind === "경력기술서 수정안" && (!app || acceptsNewSubmission(app.stage))) void tellNow("ready", a.companyId, a.id, fullName);
}
