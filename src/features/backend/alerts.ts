"use client";
/**
 * 매일 아침 스스로 오는 슬랙 알림 (backend/app/daily.py).
 * 지원 현황과 일정은 이 브라우저에만 있어서, 알림에 필요한 것(희망 직무, 마감일, 면접일, 지난 지원 사유)만 골라 서버에 맡긴다.
 * 맡기는 사람은 둘뿐이다: 내 슬랙을 연결하고 '슬랙으로 받기'를 켠 계정(내 슬랙으로), 팀 시연 키가 있는 브라우저(팀 채널로). alert-way.ts가 고른다.
 */
import * as React from "react";
import { toast } from "sonner";
import type { ApprovalRequest, Application } from "@/types";
import { useData, useMe, type UserData } from "@/stores/data";
import { alertOn, autoAlerts, type AlertDay, type AlertKind } from "@/features/alert-kinds";
import { co, job as getJob } from "@/lib/lookup";
import { seoulDay } from "@/lib/schedule";
import { acceptsNewSubmission } from "@/features/application-status";
import { accountId, alertsOn, alertWay, noteMySlack, switchTeam, useAlertWay } from "./alert-way";
import { api, BackendError, wakeBackend } from "./client";
import { yearsOf } from "./mail-pick";
import { keyHeader, readConnections } from "./reminders";
import { useAccountId } from "./use-backend";

const ID_KEY = "ss-alert-id";
const SAVED_KEY = "ss-alert-saved";
const ENDED = new Set(["최종 합격", "처우 협의", "입사 확정", "불합격", "지원 철회"]);

/** ref: 지원 건 id. 내 슬랙의 단추가 그 지원 화면을 연다 */
export interface AlertItem { company: string; title: string; date: string; ref?: string }
export interface AlertWatch {
  name: string; roles: string[]; years: number | null;
  /** 공고 목록을 볼지. 새 공고와 재도전을 둘 다 끄면 false */
  jobs: boolean; new: boolean; retry: boolean;
  /** 맡긴 공고·메일 속 관심 공고가 바뀐 소식, 메일 속 관심 공고의 마감. 찾는 일은 서버가 한다 */
  change: boolean; due: boolean;
  /** 마감 며칠 전에 알릴지 */
  days: AlertDay[];
  deadlines: AlertItem[]; interviews: AlertItem[]; past: { company: string; title: string; reason: string }[];
}
export interface AlertRow {
  /** mail: 메일로 온 관심 공고, pick: 메일에서 고른 공고, apply: 지원 결과·면접 메일, reminder: 예약한 알림 */
  id: string; kind: AlertKind | "mail" | "pick" | "apply" | "reminder"; text: string; status: string; created_at: string;
  detail: { title?: string; url?: string; strategy?: { summary: string; reason: string; points: { quote: string; prepare: string }[] } };
}

/** 서버에 맡길 것만 고른다. 경력기술서, 프로젝트, 메모는 넣지 않는다. */
export function alertWatch(d: Pick<UserData, "applications" | "calendar" | "profile" | "settings">, name: string, today = seoulDay()): AlertWatch {
  const on = (kind: AlertKind) => alertOn(d.settings, kind);
  const nameOf = (a: Application) => (a.posting?.company ?? co(a.companyId)?.name ?? "").slice(0, 100);
  const titleOf = (a: Application) => (a.posting?.title ?? getJob(a.jobId)?.title ?? "").slice(0, 200);
  const refOf = (a?: Application) => (a && /^[\w-]{1,120}$/.test(a.id) ? { ref: a.id } : {});
  const known = d.applications.filter(nameOf);
  return {
    name, roles: d.profile.desiredRoles.map((r) => r.slice(0, 100)).slice(0, 20), years: yearsOf(d.profile),
    jobs: on("new") || on("retry"), new: on("new"), retry: on("retry"), change: on("change"), due: on("deadline"), days: autoAlerts(d.settings).days,
    deadlines: !on("deadline") ? [] : known.filter((a) => a.stage === "지원 준비" && seoulDay(a.deadline) >= today)
      .map((a) => ({ company: nameOf(a), title: titleOf(a), date: seoulDay(a.deadline), ...refOf(a) })).slice(0, 100),
    interviews: !on("eve") ? [] : d.calendar.filter((c) => c.kind === "면접" && seoulDay(c.date) >= today).flatMap((c) => {
      const app = d.applications.find((a) => a.id === c.applicationId);
      if (app && ENDED.has(app.stage)) return [];
      // 지원 건과 이어지지 않은 일정은 제목으로 부른다: '카카오 1차 면접' → '카카오 1차'
      const company = (app && nameOf(app)) || c.title.replace(/\s*면접\s*$/, "").trim();
      return company ? [{ company: company.slice(0, 100), title: c.title.slice(0, 200), date: seoulDay(c.date), ...refOf(app) }] : [];
    }).slice(0, 100),
    past: known.filter((a) => (a.stage === "불합격" || a.stage === "지원 철회") && a.outcome?.reason?.trim())
      .map((a) => ({ company: nameOf(a), title: titleOf(a), reason: a.outcome!.reason!.trim().slice(0, 1000) })).slice(0, 30),
  };
}

function alertId() {
  const saved = window.localStorage.getItem(ID_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  window.localStorage.setItem(ID_KEY, id);
  return id;
}
/** 예제 사용자는 이름(성 빼고), 로그인한 사람은 이름을 넣지 않는다 */
const callName = (fullName: string) => (accountId() ? "" : fullName.slice(1));

/** 무엇을 어디에 맡겨 두었는지. 받는 곳이 바뀌거나 날이 바뀌면 다시 맡긴다 */
const savedAs = (watch: AlertWatch) => `${alertWay().to} ${accountId() ?? ""} ${seoulDay()}${JSON.stringify(watch)}`;

/** agree: 내 슬랙으로 받겠다고 방금 켰는지. 켜지 않은 계정이면 서버가 저장하지 않고 false를 준다 */
async function save(watch: AlertWatch, { check = false, agree = false } = {}): Promise<boolean> {
  await wakeBackend();
  const { ok } = await api<{ ok: boolean }>("alerts/watch", { method: "POST", body: { id: alertId(), watch, check, agree }, headers: keyHeader() });
  if (ok) window.localStorage.setItem(SAVED_KEY, savedAs(watch));
  return ok;
}

/** 바뀐 것이 있거나 오늘 처음 열었으면 서버에 맡긴 정보를 새로 고친다 */
export function useAlertSync() {
  const { user, data: d, mine } = useMe();
  const account = useAccountId();
  const way = useAlertWay();
  React.useEffect(() => { // 내 슬랙을 다른 기기에서 연결했거나 껐을 수 있다. 답은 readConnections가 적어 둔다
    if (account) void readConnections().catch(() => undefined);
  }, [account]);
  React.useEffect(() => {
    if (!d || !way.on || (way.to === "mine" && !mine)) return; // 내 슬랙에는 내 작업 공간의 것만
    const timer = setTimeout(() => {
      const watch = alertWatch(d, callName(user.name));
      if (window.localStorage.getItem(SAVED_KEY) === savedAs(watch)) return;
      save(watch).then((ok) => { if (!ok) noteMySlack({ on: true, alerts: false }); }) // 다른 기기에서 껐다
        .catch((error) => { if (way.to === "mine" && error instanceof BackendError && error.status === 403) noteMySlack(undefined); }); // 다른 기기에서 연결을 끊었다
    }, 3000);
    return () => clearTimeout(timer);
  }, [d, mine, user.name, way]);
}

const current = () => {
  const s = useData.getState();
  return s.byUser[s.currentUserId];
};

/** '지금 확인하기' */
export const checkAlerts = (fullName: string) => save(alertWatch(current(), callName(fullName)), { check: true });

/** 서버에 맡긴 알림 정보를 지운다. 알림을 끄는 것은 아니라서, 화면이 데모 사용자로 돌아가면 데모 자료로 다시 맡긴다 */
export async function dropAlertWatch() {
  await wakeBackend();
  await api(`alerts/watch/${alertId()}`, { method: "DELETE", headers: keyHeader() });
}

/** '슬랙으로 받기'. 내 슬랙이면 계정에, 팀 채널이면 이 브라우저에 켜고 끈다 */
export async function setAlerts(on: boolean, fullName: string) {
  const { to } = alertWay();
  if (!on) {
    await dropAlertWatch();
    window.localStorage.removeItem(SAVED_KEY);
  }
  if (to !== "mine") switchTeam(on);
  if (on && !(await save(alertWatch(current(), callName(fullName)), { agree: to === "mine" }))) throw new Error("슬랙 연결을 확인하지 못했어요.");
  if (to === "mine") noteMySlack({ on: true, alerts: on });
}

export async function readAlerts() {
  await wakeBackend();
  return api<{ slack: boolean; alerts: AlertRow[] }>(`alerts?id=${alertId()}`, { headers: keyHeader() });
}

async function tellNow(kind: "passed" | "ready", company: string | undefined, target: string, fullName: string) {
  if (!company || !alertsOn() || !alertOn(current().settings, kind)) return;
  try {
    await wakeBackend();
    const ref = `${current()?.workspaceId ?? ""}:${target}`.slice(0, 200); // 초기화하면 새 작업 공간이라 다시 알린다
    const { slack } = await api<{ slack: string | null }>("alerts/now", {
      method: "POST", body: { id: alertId(), name: callName(fullName), kind, company, ref }, headers: keyHeader(),
    });
    if (slack === "보냄") toast("슬랙으로도 알렸어요.");
    else if (slack) toast.error(`슬랙 알림을 ${slack}`);
  } catch {
    toast.error("슬랙 알림을 보내지 못했어요.");
  }
}

/** 서류 합격으로 바꿔 면접 준비 자료가 만들어졌을 때 */
export const tellPassed = (app: Pick<Application, "id" | "companyId" | "posting">, fullName: string) => tellNow("passed", app.posting?.company ?? co(app.companyId)?.name, app.id, fullName);

/** 아직 내지 않은 공고의 지원서 수정안을 승인했을 때 */
export function tellReady(a: Pick<ApprovalRequest, "id" | "kind" | "companyId" | "jobId">, fullName: string) {
  const app = current()?.applications.find((x) => x.jobId === a.jobId);
  if (a.kind === "경력기술서 수정안" && (!app || acceptsNewSubmission(app.stage))) void tellNow("ready", co(a.companyId)?.name, a.id, fullName);
}
