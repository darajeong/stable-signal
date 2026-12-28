"use client";
/**
 * 메일 속 공고와 비교할 '경력 요약'을 서버에 맡긴다 (backend/app/mail_pick.py).
 * 경력은 이 브라우저에만 있어서, 본인이 동의하고 켰을 때만 비교에 필요한 것만 보낸다. 이름, 연락처, 연봉, 회사 이름은 넣지 않는다.
 * 켠 브라우저에서만 바뀐 내용을 다시 맡긴다. 다른 기기의 빈 자료가 덮어쓰지 않게 한다.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { knownYears } from "@/features/career-years";
import { projectDoc } from "@/features/rag/docs";
import { hidePersonal } from "@/features/site-ai/client";
import { useMe, type UserData } from "@/stores/data";
import type { CareerProfile } from "@/types";
import { api, BackendError, wakeBackend } from "./client";
import { mailsKey, type Mails } from "./mails";
import { call } from "./reminders";
import { useAccountId } from "./use-backend";

/** 켠 브라우저라는 표시와 마지막으로 맡긴 내용: {account, sent}. 계정을 지우면 함께 지워진다(erase-account.ts) */
const KEPT_KEY = "ss-mail-pick";
const WAIT_MS = 5_000;

export interface PickProfile { roles: string[]; years: number | null; places: string[]; styles: string[]; skills: string[]; experiences: { title: string; text: string }[] }

const short = (values: string[], count: number) => values.map((v) => v.trim().slice(0, 100)).filter(Boolean).slice(0, count);
/** 서버에 맡길 총 경력. 적지 않았으면 모름(null) (features/career-years.ts) */
export const yearsOf = (p: Pick<CareerProfile, "totalYears" | "segment">): number | null => {
  const years = knownYears(p);
  return years === null ? null : Math.min(60, Math.floor(years));
};
/** '기간·소속' 줄에는 다닌 회사 이름이 있어서 뺀다 */
const withoutOrg = (text: string) => text.split("\n").filter((line) => !line.startsWith("기간·소속")).join("\n");

export function pickProfile(d: Pick<UserData, "profile" | "projects">): PickProfile {
  const p = d.profile;
  return {
    roles: short(p.desiredRoles, 20), years: yearsOf(p),
    places: short(p.locations, 30), styles: short(p.workStyle, 10), skills: short(p.skills, 60),
    experiences: d.projects.filter((x) => !x.archived && x.name.trim()).slice(0, 30)
      .map((x) => ({ title: hidePersonal(x.name.trim()).slice(0, 200), text: hidePersonal(withoutOrg(projectDoc(x).text)).slice(0, 800) })),
  };
}
/** 희망 직무나 경험이 하나는 있어야 비교할 수 있다 */
export const canPick = (profile: PickProfile) => profile.roles.length > 0 || profile.experiences.length > 0;

const keep = (account: string, profile: PickProfile) => window.localStorage.setItem(KEPT_KEY, JSON.stringify({ account, sent: JSON.stringify(profile) }));
export function keptProfile(account: string): string | null {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEPT_KEY) ?? "null");
    return kept?.account === account ? kept.sent : null;
  } catch { return null; }
}

/** 동의하고 켠다. 답이 온 뒤에도 서버는 이미 읽어 둔 메일을 이어서 비교한다(pick.working) */
export async function startPicking(account: string, profile: PickProfile): Promise<Mails> {
  await wakeBackend();
  const got = await api<Mails>("mails/profile?first=true", { method: "PUT", body: profile });
  keep(account, profile);
  return got;
}
/** 바뀐 경력으로 새로 고친다. 이미 켜 둔 사람만 */
export async function refreshPicking(account: string, profile: PickProfile): Promise<Mails> {
  const got = await call<Mails>("mails/profile", { method: "PUT", body: profile });
  keep(account, profile);
  return got;
}
export async function stopPicking() {
  await call<{ ok: boolean }>("mails/profile", { method: "DELETE" });
  forgetProfile();
}
/** 서버가 요약을 지웠을 때(메일 읽기 끄기, 구글 연결 끊기) 이 브라우저의 표시도 지운다 */
export const forgetProfile = () => window.localStorage.removeItem(KEPT_KEY);

/** 켠 브라우저에서 희망 조건이나 경험을 고치면 맡긴 요약도 바꾼다 */
export function usePickSync() {
  const { data: d, mine } = useMe();
  const account = useAccountId();
  const client = useQueryClient();
  React.useEffect(() => {
    if (!d || !mine || !account || keptProfile(account) === null) return;
    const timer = setTimeout(() => {
      const profile = pickProfile(d), kept = keptProfile(account);
      if (kept === null || kept === JSON.stringify(profile) || !canPick(profile)) return;
      refreshPicking(account, profile).then((got) => client.setQueryData(mailsKey(account), got)).catch((error) => {
        if (error instanceof BackendError && error.status === 409) forgetProfile(); // 다른 기기에서 껐다
      });
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [d, mine, account, client]);
}
