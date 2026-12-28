"use client";
import type { SheetPlan } from "@/features/career-sheet";
import type { SavedHistory } from "@/features/career-history";
import type { TodayState } from "@/features/today";
import type { FactKey } from "@/features/profile-facts";
import type { FoundCompanyCard } from "@/features/dart/cards";
import { useMemo } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  AppStage, Application, CalendarEvent, CareerDocument, CareerProfile, FortuneResult, InterviewRecord, JobEvent, Offer, Project, Resume, ResumeVersion, RoleKey, ValueAnswer,
} from "@/types";
import { type EngineState, approve as engineApprove, reject as engineReject, snooze as engineSnooze, processEvent, makeEvent, latestVersion } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { applySignalEffect, toSnapshots } from "@/features/agent/signals";
import { JOBS, LG_DEADLINE, LG_OLD_DEADLINE } from "@/mocks/jobs";
import type { ScenarioResult } from "@/features/agent/scenarios";
import { CALENDAR, DOCUMENTS, INTERVIEW_RECORDS, OFFERS, USERS } from "@/mocks/users";
import { OLD_DEMO_VALUE_ANSWERS } from "@/mocks/personal";
import type { CoverLetterDocument } from "@/features/cover-letter";
import { appendResumeVersion } from "@/features/resume-versions";
import { buildBaseResumeHtml } from "@/features/resume";
import { clearOldDefaults, DEFAULT_DEMO_USER, isMyWorkspace, myUser, type MyAccount } from "@/lib/my-workspace";
import { FIXTURE_DAY, seoulDay, seoulDaysBetween, shiftDemoDate } from "@/lib/schedule";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { dropNoise } from "@/features/skill-noise";
import { moveStage } from "@/features/my-application";
import { uid } from "@/lib/utils";
import type { ReadResult } from "@/features/ingest";
import type { WorkspaceLocation } from "@/features/workspace-navigation";
import type { JobRecord } from "@/features/job-history";
import type { RealJob } from "@/features/real-jobs/boards";
import type { AutoAlertChoice } from "@/features/alert-kinds";

export type ReminderChannel = "calendar" | "gmail" | "slack";
/** 말로 예약한 알림. shown이면 사이트에 이미 띄웠다. serverId가 있으면 서버도 다른 곳으로 알린다 */
export interface Reminder { id: string; title: string; at: string; serverId?: string; shown?: boolean; channels?: ReminderChannel[] }
export interface ChatReminder { title: string; at: string; channels: ReminderChannel[]; state: "확인" | "예약" | "취소"; /** 예약한 알림의 id */ reminderId?: string; /** 이 알림을 대신한다(바꾸기) */ replaces?: string; /** 취소한 이유 */ note?: string }
export interface ChatMessage { /** 알림 예약 확인 카드 */ reminder?: ChatReminder; /** 알림 시각을 되물은 말 */ asksTime?: boolean; id: string; role: "user" | "assistant"; text: string; at: string; context?: string; contextKey?: string; tone?: string; actions?: { label: string; kind: "apply" | "open"; payload: string }[]; evidence?: { label: string; href: string }[]; sources?: { title: string; text: string; href: string }[]; /** 메일로 온 공고를 말한 답 */ mail?: boolean; /** 이어서 물어볼 말 */ asks?: string[] }
export interface PracticeSession { id: string; at: string; companyId?: string; jobId?: string; jobVersion?: number; type: string; interviewer: string; difficulty: string; items: { q: string; a: string; secs: number; score: number; feedback: string[]; /** AI가 채점했는지 */ ai?: boolean; followUp?: string; basis?: import("@/types").InterviewQuestion["basis"] }[]; total: number }

export interface Settings {
  notifications: { action: boolean; hold: boolean; schedule: boolean; email: boolean; push: boolean };
  /** 저절로 오는 슬랙 알림의 종류와 마감 며칠 전. 고르기 전에는 없다 (features/alert-kinds.ts) */
  autoAlerts?: AutoAlertChoice;
  aiTone: "기본(상황별)" | "따뜻한 선배" | "담백한 전문가" | "직설적인 코치";
  writingStyle: "간결형" | "성과 중심" | "스토리텔링";
  autoScope: { roles: boolean; companies: boolean; keywords: string[] };
  email: { connected: boolean; address: string };
  plan: "Free" | "Pro";
  avatar?: string;
}

export interface UserData extends EngineState {
  /** 로그인한 사람의 작업 공간에만 있다 (lib/my-workspace.ts) */
  account?: MyAccount;
  workspaceId?: string;
  scheduleDay?: string;
  documents: CareerDocument[];
  calendar: CalendarEvent[];
  resumes: Resume[];
  interviewRecords: InterviewRecord[];
  practice: PracticeSession[];
  valueAnswers: ValueAnswer[];
  /** 슬랙으로 보낸 알림을 여기까지 봤다. 종의 빨간 숫자에 쓴다 */
  alertsSeenAt?: string;
  valueKeywords: string[];
  valuesUseInApplications: boolean;
  fortunes: FortuneResult[];
  offers: Offer[];
  favoriteJobs: string[];
  excludedRecommendationJobs?: string[];
  favoriteCompanies: string[];
  /** DART에서 찾아 별표한 회사의 이름. 고유번호 → 이름 */
  companyNames?: Record<string, string>;
  /** 기업 검색에서 찾아서 연 회사. 다음에 목록에 카드로 보인다 (features/dart/cards.ts) */
  foundCompanies?: Record<string, FoundCompanyCard>;
  monitoredJobs: string[];
  compareJobs: string[];
  /** 경력기술서에서 한 번이라도 차 있던 칸. 일부러 지운 칸을 다시 채우지 않는다 (features/profile-facts.ts) */
  filledFacts?: FactKey[];
  /** 비교함에 담은 실제 공고 */
  compareReal?: RealJob[];
  chat: ChatMessage[];
  reminders?: Reminder[];
  /** 홈 캘린더에서 구글 일정을 잠시 감췄는지 */
  hideGoogleEvents?: boolean;
  /** 홈의 오늘 할 일(features/today.ts) */
  today?: TodayState;
  settings: Settings;
  demoResults: Record<string, ScenarioResult>;
  personalityInput: string;
  onboarded: boolean;
  /** 모두 숨겨진 프로젝트를 한 번 되돌렸는지 (showHidden) */
  shownAgain?: boolean;
  checklist90: Record<string, boolean>;
  interviewChecklist: Record<string, boolean>;
  coverLetters: CoverLetterDocument[];
  /** 직무 탐색 > 분석 기록 (예전에 저장된 데이터에는 없을 수 있다) */
  jobHistory?: JobRecord[];
  recentLocations?: WorkspaceLocation[];
  /** 나와의 적합도 › 객관적 준비사항: 사용자가 직접 고친 현재 수준 (항목 id → 1~5) */
  skillLevels?: Record<string, number>;
  /** 자료마다 마지막으로 읽은 때 */
  readResults?: ReadResult[];
  /** 경력기술서: 고른 공고와, 공고마다 따로 쓴 글 (features/career-sheet.ts) */
  careerTarget?: string;
  careerSheets?: Record<string, SheetPlan>;
  /** 자료에서 찾은 학력·회사·교육 과정 (features/career-history.ts) */
  history?: SavedHistory;
}

/** '지켜보는 대상' 탭을 없앴다(12/28 다라). 거기서만 고르던 제외 기업과 끈 알림은 되돌릴 곳이 없으니 처음 값으로 둔다. 마감 기간은 환경설정에서 고른다 */
const openWatch = (d: UserData): UserData => (d.watchRules ? { ...d, watchRules: { ...defaultWatchRules, deadlineDays: d.watchRules.deadlineDays } } : d);
/** 새벽 버전에서는 체크가 '보여 주기'였다가 '숨기기'로 바뀌었다. 그때 체크를 모두 푼 사람은 전부 숨겨진 채로 남아서, 한 번만 다시 보여 준다 (12/28 다라) */
export const showHidden = (id: string, d: UserData): UserData => (!isMyWorkspace(id) || d.shownAgain ? d : { ...d, shownAgain: true, projects: d.projects?.length > 1 && d.projects.every((p) => p.archived) ? d.projects.map((p) => ({ ...p, archived: false })) : d.projects });
const clearDefaults = (d: UserData): UserData => (d.profile ? { ...d, profile: clearOldDefaults(d.profile) } : d);

const demoUser = (userId: string) => USERS.find((u) => u.id === userId)!;

/** 데모 사용자는 예시 자료로, 로그인한 사람은 빈 작업 공간으로 시작한다 */
function seedUser(userId: string, account?: MyAccount): UserData {
  const mine = isMyWorkspace(userId);
  const now = new Date().toISOString();
  const day = seoulDay(now);
  const offset = seoulDaysBetween(FIXTURE_DAY, day);
  const engine = buildSeedState(userId, day, now);
  const user = mine ? myUser(userId, account) : demoUser(userId);
  const baseHtml = buildBaseResumeHtml(engine.profile, user.name, engine.projects);
  const v0: ResumeVersion = { id: uid("ver"), label: "원본 (업로드 문서 기준)", createdAt: "2026-11-20T21:20:00+09:00", html: baseHtml, source: "원본" };
  return {
    ...engine,
    ...(account ? { account } : {}),
    scheduleDay: day,
    workspaceId: uid("workspace"),
    documents: structuredClone(DOCUMENTS.filter((d) => d.userId === userId)),
    calendar: CALENDAR.filter(c => c.userId === userId).map(c => {
      const app = engine.applications.find(a => a.id === c.applicationId);
      const date = c.kind === "마감" && app ? seoulDay(app.deadline) : shiftDemoDate(c.date, offset);
      return { ...c, date };
    }),
    resumes: mine ? [] : [
      { id: `resume-${userId}-master`, userId, title: "마스터 경력기술서", kind: "경력기술서", html: baseHtml, updatedAt: now, versions: [v0] },
      ...(userId === "dara" ? [
        { id: `resume-${userId}-lg`, userId, title: "LG전자 TVOD 제휴마케팅 경력기술서", kind: "경력기술서" as const, jobId: "lg-tvod", applicationId: "app-dara-lg-tvod", html: baseHtml, updatedAt: now, versions: [v0] },
        // 일관성 경보 데모: 토스에 낸 지원서에는 같은 프로젝트 수치가 다르게 적혀 있다 (원본은 +38%)
        (() => { const html = baseHtml.replace("TVOD 매출 +38%", "TVOD 매출 +45%"); return { id: `resume-${userId}-toss`, userId, title: "토스 PM 경력기술서 (제출본)", kind: "경력기술서" as const, jobId: "toss-pm", applicationId: "app-dara-toss-pm", html, updatedAt: "2026-12-05T10:00:00+09:00", versions: [{ ...v0, id: uid("ver"), label: "토스 제출본", html }] }; })(),
      ] : []),
    ],
    interviewRecords: structuredClone(INTERVIEW_RECORDS.filter(r => r.userId === userId).map(r => ({ ...r, date: shiftDemoDate(r.date, offset) }))),
    ...(mine && { shownAgain: true }),
    practice: [],
    valueAnswers: [],
    valueKeywords: [],
    valuesUseInApplications: false,
    fortunes: [],
    offers: userId === "dara" ? OFFERS.map(offer => ({ ...offer, unknown: [...offer.unknown], startDate: offer.startDate === "-" ? "-" : shiftDemoDate(offer.startDate, offset) })) : [],
    favoriteJobs: userId === "dara" ? ["lg-tvod", "samsung-gbs"] : [],
    favoriteCompanies: userId === "dara" ? ["lg", "naver"] : [],
    monitoredJobs: userId === "dara" ? ["lg-tvod", "naver-ai-svc", "samsung-gbs"] : mine || userId === "jihoon" ? [] : ["lg-tvod", "samsung-gbs"],
    compareJobs: [],
    chat: [],
    settings: {
      notifications: { action: true, hold: true, schedule: true, email: false, push: true },
      aiTone: "기본(상황별)", writingStyle: "성과 중심",
      autoScope: { roles: true, companies: true, keywords: userId === "dara" ? ["제휴", "플랫폼", "TVOD"] : [...engine.profile.desiredRoles] },
      email: { connected: false, address: "" }, plan: "Pro",
    },
    demoResults: {},
    personalityInput: "",
    onboarded: !mine,
    checklist90: {},
    interviewChecklist: {},
    coverLetters: [],
  };
}

interface DataState {
  currentUserId: string;
  isGuest: boolean;
  loggedIn: boolean;
  byUser: Record<string, UserData>;
  hydrated: boolean;
  setHydrated: () => void;
  login: (userId: string, guest?: boolean, account?: MyAccount) => void;
  logout: () => void;
  /** 한 사람의 작업 공간을 이 브라우저에서 없앤다(계정 전체 삭제) */
  forget: (userId: string) => void;
  switchUser: (userId: string) => void;
  resetUser: (userId?: string) => void;
  resetAll: () => void;
  update: (fn: (d: UserData) => Partial<UserData>) => void;
  // 엔진
  ingest: (e: JobEvent) => ReturnType<typeof processEvent>;
  approveRequest: (id: string, opts?: { choices?: Record<string, string> }) => ReturnType<typeof engineApprove> & { effect?: string };
  rejectRequest: (id: string) => boolean;
  snoozeRequest: (id: string) => boolean;
  moveApplication: (appId: string, stage: AppStage) => ReturnType<typeof processEvent> | null;
  // 사건 2·3·4·6
  sendDisclosure: (disclosureId: string) => ReturnType<typeof processEvent>;
  checkConsistency: (resumeId: string) => ReturnType<typeof processEvent>;
  checkMarket: (resumeId?: string) => ReturnType<typeof processEvent>;
  setOutcome: (appId: string, outcome: Application["outcome"]) => void;
  // 도메인 편의
  setProfile: (p: Partial<CareerProfile>) => void;
  upsertProject: (p: Project) => void;
  removeProject: (id: string) => void;
  saveResume: (id: string, html: string, versionLabel?: string, source?: ResumeVersion["source"]) => void;
  markRead: (id?: string) => void;
}

const mutateUser = (s: DataState, fn: (d: UserData) => Partial<UserData>) => {
  const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
  return { byUser: { ...s.byUser, [s.currentUserId]: { ...d, ...fn(d) } } };
};

// 전환·초기화 전에 시작된 비동기 작업은 새 작업 공간에 쓰지 않는다.
function scopedUpdate(set: (fn: (s: DataState) => Partial<DataState>) => void): DataState["update"] {
  const update: DataState["update"] = (fn) => set((s) => s.update === update ? mutateUser(s, fn) : s);
  return update;
}

export const STORAGE_KEY = "ss-data-v1";

/** 예전에 저장한 LG전자 공고 마감(12/23)을 새 날짜로 옮긴다. 승인·지원서·기록은 그대로 둔다 */
function moveLgDeadline(d: UserData): UserData {
  const versions = d.jobVersions?.["lg-tvod"];
  if (!versions?.some((v) => v.deadline === LG_OLD_DEADLINE)) return d;
  const appIds = new Set(d.applications.filter((a) => a.jobId === "lg-tvod").map((a) => a.id));
  return {
    ...d,
    jobVersions: { ...d.jobVersions, "lg-tvod": versions.map((v) => (v.deadline === LG_OLD_DEADLINE ? { ...v, deadline: LG_DEADLINE } : v)) },
    applications: d.applications.map((a) => (appIds.has(a.id) && a.deadline === LG_OLD_DEADLINE ? { ...a, deadline: LG_DEADLINE } : a)),
    calendar: d.calendar.map((c) => (c.kind === "마감" && c.applicationId && appIds.has(c.applicationId) && c.date === seoulDay(LG_OLD_DEADLINE) ? { ...c, date: seoulDay(LG_DEADLINE) } : c)),
  };
}

/** 예전에 처음부터 적혀 있던 가치관 답을 지운다. 직접 쓰거나 고친 답은 그대로 둔다 */
function dropDemoAnswers(d: UserData): UserData {
  if (!d.valueAnswers?.some((a) => OLD_DEMO_VALUE_ANSWERS.includes(a.answer))) return d;
  return { ...d, valueAnswers: d.valueAnswers.filter((a) => !OLD_DEMO_VALUE_ANSWERS.includes(a.answer)) };
}

export const useData = create<DataState>()(
  persist(
    (set, get) => ({
      currentUserId: "dara",
      isGuest: true,
      loggedIn: false,
      byUser: {},
      hydrated: false,
      setHydrated: () => set({ hydrated: true }),
      login: (userId, guest = false, account) => set((s) => {
        const saved = s.byUser[userId];
        return {
          update: scopedUpdate(set), currentUserId: userId, isGuest: guest, loggedIn: true,
          byUser: saved && !account ? s.byUser : { ...s.byUser, [userId]: saved ? { ...saved, account } : seedUser(userId, account) },
        };
      }),
      // 내 작업 공간은 지우지 않고 남겨 두고(다시 로그인하면 이어서 쓴다), 화면은 게스트 데모로 돌린다
      logout: () => set(() => ({ loggedIn: false, isGuest: true, currentUserId: DEFAULT_DEMO_USER, update: scopedUpdate(set) })),
      forget: (userId) => set((s) => ({ byUser: Object.fromEntries(Object.entries(s.byUser).filter(([id]) => id !== userId)) })),
      switchUser: (userId) => set((s) => ({ update: scopedUpdate(set), currentUserId: userId, byUser: s.byUser[userId] ? s.byUser : { ...s.byUser, [userId]: seedUser(userId) } })),
      // 직접 적은 이름은 남긴다. 지우면 처음 온 사람으로 보고 안내 화면(/onboarding)으로 보낸다
      resetUser: (userId) => set((s) => {
        const id = userId ?? s.currentUserId;
        const seed = seedUser(id, s.byUser[id]?.account);
        const name = s.byUser[id]?.profile?.name;
        return { update: id === s.currentUserId ? scopedUpdate(set) : s.update, byUser: { ...s.byUser, [id]: name === undefined ? seed : { ...seed, profile: { ...seed.profile, name } } } };
      }),
      // 데모 사용자만 처음으로 되돌린다. 로그인한 사람의 작업 공간은 건드리지 않는다
      resetAll: () => set((s) => ({
        update: scopedUpdate(set),
        byUser: { ...Object.fromEntries(Object.entries(s.byUser).filter(([id]) => isMyWorkspace(id))), ...(isMyWorkspace(s.currentUserId) ? {} : { [s.currentUserId]: seedUser(s.currentUserId) }) },
      })),
      update: scopedUpdate(set),
      ingest: (e) => {
        const s = get();
        const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
        const r = processEvent(d, { ...e, userId: s.currentUserId });
        const app = (e.type === "JOB_UPDATED" || e.type === "JOB_CREATED")
          ? r.state.applications.find(a => a.jobId === e.jobId && a.userId === s.currentUserId)
          : undefined;
        set((st) => mutateUser(st, () => app ? {
          ...r.state,
          calendar: d.calendar.map(item => item.applicationId === app.id && item.kind === "마감"
            ? { ...item, date: seoulDay(app.deadline) } : item),
        } : r.state));
        return r;
      },
      approveRequest: (id, opts) => {
        const s = get();
        let d = s.byUser[s.currentUserId];
        // 일관성 수정안: 사용자가 고른 문장을 결과물에 먼저 기록
        if (opts?.choices) d = { ...d, approvals: d.approvals.map((a) => (a.id === id && a.signal?.type === "consistency" ? { ...a, signal: { ...a.signal, items: a.signal.items.map((it) => ({ ...it, chosenLine: opts.choices![it.id] ?? it.chosenLine })) } } : a)) };
        const r = engineApprove(d, id);
        let effect: string | undefined;
        let extra: Partial<UserData> = {};
        const approved = r.code === "APPROVED" ? r.state.approvals.find((a) => a.id === id) : undefined;
        if (approved?.signal) {
          const out = applySignalEffect({ approval: approved, applications: d.applications, resumes: d.resumes, projects: d.projects, userId: d.userId, nowIso: new Date().toISOString() });
          if (out) {
            effect = out.summary;
            extra = { ...(out.applications ? { applications: out.applications } : {}), ...(out.resumes ? { resumes: out.resumes } : {}) };
            if (out.applicationId) r.state.approvals = r.state.approvals.map((a) => (a.id === id ? { ...a, applicationId: out.applicationId } : a));
          }
        }
        set((st) => mutateUser(st, () => ({ approvals: r.state.approvals, outbox: r.state.outbox, ...extra })));
        return { ...r, effect };
      },
      rejectRequest: (id) => {
        const s = get();
        const r = engineReject(s.byUser[s.currentUserId], id);
        set((st) => mutateUser(st, () => ({ approvals: r.state.approvals })));
        return r.ok;
      },
      snoozeRequest: (id) => {
        const s = get();
        const before = s.byUser[s.currentUserId];
        const result = engineSnooze(before, id);
        if (result === before) return false;
        set(st => mutateUser(st, () => ({ approvals: result.approvals })));
        return result.approvals.find(item => item.id === id)?.status === "나중에";
      },
      moveApplication: (appId, stage) => {
        const s = get();
        const d = s.byUser[s.currentUserId];
        const app = d.applications.find((a) => a.id === appId);
        if (!app || app.stage === stage) return null;
        // 로그인한 사람의 지원 건은 단계와 이력만 바꾼다. 아래의 시그 작업은 예시 자료로 보여 주는 것이다
        if (isMyWorkspace(s.currentUserId)) {
          set((st) => mutateUser(st, (dd) => ({ applications: dd.applications.map((a) => (a.id === appId ? moveStage(a, stage) : a)) })));
          return null;
        }
        const v = latestVersion(d, app.jobId);
        const r = processEvent(d, makeEvent(s.currentUserId, "APPLICATION_STATUS_CHANGED", app.jobId, v.version, { toStage: stage, applicationId: appId }, "사용자 상태 변경"));
        set((st) => mutateUser(st, () => r.state));
        return r;
      },
      sendDisclosure: (disclosureId) => {
        const s = get();
        const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
        const r = processEvent(d, makeEvent(s.currentUserId, "DISCLOSURE_FILED", "", 0, { disclosureId }, "OpenDART Mock Adapter"));
        set((st) => mutateUser(st, () => r.state));
        return r;
      },
      checkConsistency: (resumeId) => {
        const s = get();
        const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
        const r = processEvent(d, makeEvent(s.currentUserId, "RESUME_SAVED", d.resumes.find((x) => x.id === resumeId)?.jobId ?? "", 0, { resumeId, resumes: toSnapshots(d.resumes) }, "지원서 저장"));
        set((st) => mutateUser(st, () => r.state));
        return r;
      },
      checkMarket: (resumeId) => {
        const s = get();
        const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
        const target = resumeId ?? d.resumes.find((x) => x.id === `resume-${d.userId}-master`)?.id ?? d.resumes[0]?.id;
        const r = processEvent(d, makeEvent(s.currentUserId, "MARKET_SIGNAL", JOBS[0].id, 0, { resumeId: target, resumes: toSnapshots(d.resumes) }, "관심 직무 공고 흐름"));
        set((st) => mutateUser(st, () => r.state));
        return r;
      },
      setOutcome: (appId, outcome) => set((st) => mutateUser(st, (d) => {
        const app = d.applications.find((a) => a.id === appId);
        // 사유가 없어 보류(HOLD)됐던 같은 회사의 재도전 판단은 다시 받을 수 있게 처리 이력에서 뺀다
        const reopen = new Set(d.runs.filter((r) => r.reasonCode === "RETRY_REASON_MISSING" && JOBS.find((j) => j.id === r.jobId)?.companyId === app?.companyId).map((r) => `${d.userId}:${r.jobId}:`));
        return {
          applications: d.applications.map((a) => (a.id === appId ? { ...a, outcome, updatedAt: new Date().toISOString() } : a)),
          processedKeys: d.processedKeys.filter((k) => ![...reopen].some((p) => k.startsWith(p) && k.endsWith(":JOB_CREATED"))),
        };
      })),
      setProfile: (p) => set((st) => mutateUser(st, (d) => ({ profile: { ...d.profile, ...p } }))),
      upsertProject: (p) => set((st) => mutateUser(st, (d) => ({ projects: d.projects.some((x) => x.id === p.id) ? d.projects.map((x) => (x.id === p.id ? p : x)) : [p, ...d.projects] }))),
      removeProject: (id) => set((st) => mutateUser(st, (d) => ({ projects: d.projects.filter((x) => x.id !== id) }))),
      saveResume: (id, html, versionLabel, source = "자동 저장") => set((st) => mutateUser(st, (d) => ({
        resumes: d.resumes.map((r) => {
          if (r.id !== id) return r;
          const now = new Date().toISOString();
          return versionLabel
            ? appendResumeVersion(r, { id: uid("ver"), label: versionLabel, createdAt: now, html, source })
            : { ...r, html, updatedAt: now };
        }),
      }))),
      markRead: (id) => set((st) => mutateUser(st, (d) => ({ notifications: d.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) }))),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ currentUserId: s.currentUserId, isGuest: s.isGuest, loggedIn: s.loggedIn, byUser: s.byUser }),
      merge: (saved, current) => {
        const s = saved as Partial<DataState> | undefined;
        if (!s?.byUser) return { ...current, ...s };
        return { ...current, ...s, byUser: Object.fromEntries(Object.entries(s.byUser).map(([id, d]) => [id, showHidden(id, openWatch(dropNoise(clearDefaults(dropDemoAnswers(moveLgDeadline(d))))))])) };
      },
      // 이미 읽은 탭이 다른 탭을 따라갈 때는 다시 쓰지 않는다. 되쓰면 그사이 다른 탭이 저장한 내용이 사라진다
      onRehydrateStorage: () => (state) => { if (!state?.hydrated) state?.setHydrated(); },
    },
  ),
);

/**
 * 같은 브라우저의 다른 탭이 저장하면 이 탭도 바로 따라간다.
 * 맞추지 않으면 한 탭에서 거절한 요청을 다른 탭의 옛 화면에서 승인할 수 있고, 나중에 저장한 탭이 앞선 기록을 지운다.
 */
export function syncFromOtherTab(event: Pick<StorageEvent, "key" | "newValue">) {
  if (event.key !== STORAGE_KEY || !event.newValue) return;
  const before = useData.getState();
  const workspace = before.byUser[before.currentUserId]?.workspaceId;
  void useData.persist.rehydrate();
  const after = useData.getState();
  // 다른 탭이 사용자를 바꾸거나 초기화했으면, 그 전에 시작한 작업은 새 작업 공간에 쓰지 않는다
  if (after.currentUserId !== before.currentUserId || after.byUser[after.currentUserId]?.workspaceId !== workspace) {
    useData.setState({ update: scopedUpdate(useData.setState) });
  }
}
if (typeof window !== "undefined") window.addEventListener("storage", syncFromOtherTab);

/** 현재 사용자 데이터 (없으면 시드) */
export function useMe() {
  const id = useData((s) => s.currentUserId);
  const d = useData((s) => s.byUser[s.currentUserId]);
  const account = d?.account;
  const name = d?.profile?.name;
  const user = useMemo(() => (isMyWorkspace(id) ? myUser(id, account, name) : demoUser(id)), [id, account, name]);
  return { user, data: d, userId: id, /** 로그인한 내 작업 공간인지. 아니면 데모 사용자의 예시 자료다 */ mine: isMyWorkspace(id) };
}

export function ensureSeed() {
  const s = useData.getState();
  if (!s.byUser[s.currentUserId]) useData.setState({ byUser: { ...s.byUser, [s.currentUserId]: seedUser(s.currentUserId) } });
}

/** 앱 셸 내부 전용: 데이터가 보장된 현재 사용자 */
export function useUserData() {
  const { user, data, userId, mine } = useMe();
  return { user, d: data as UserData, userId, mine };
}
