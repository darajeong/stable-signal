"use client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  AppStage, Application, CalendarEvent, CareerDocument, CareerProfile, FortuneResult, InterviewRecord, JobEvent, Offer, Project, Resume, ResumeVersion, RoleKey, ValueAnswer,
} from "@/types";
import { type EngineState, approve as engineApprove, reject as engineReject, snooze as engineSnooze, processEvent, makeEvent, latestVersion } from "@/features/agent/engine";
import { buildSeedState } from "@/features/agent/seed";
import { applySignalEffect, toSnapshots } from "@/features/agent/signals";
import { JOBS } from "@/mocks/jobs";
import type { ScenarioResult } from "@/features/agent/scenarios";
import { CALENDAR, DOCUMENTS, INTERVIEW_RECORDS, OFFERS, USERS } from "@/mocks/users";
import { DEMO_VALUE_ANSWERS } from "@/mocks/personal";
import { buildBaseResumeHtml } from "@/features/resume";
import { uid } from "@/lib/utils";
import type { ReadResult } from "@/features/ingest";
import type { JobRecord } from "@/features/job-history";

export interface ChatMessage { id: string; role: "user" | "assistant"; text: string; at: string; context?: string; tone?: string; actions?: { label: string; kind: "apply" | "open"; payload: string }[]; evidence?: { label: string; href: string }[]; sources?: { title: string; text: string; href: string }[] }
export interface PracticeSession { id: string; at: string; companyId?: string; type: string; interviewer: string; difficulty: string; items: { q: string; a: string; secs: number; score: number; feedback: string[]; followUp?: string }[]; total: number }

export interface Settings {
  notifications: { action: boolean; hold: boolean; schedule: boolean; email: boolean; push: boolean };
  aiTone: "기본(상황별)" | "따뜻한 선배" | "담백한 전문가" | "직설적인 코치";
  writingStyle: "간결형" | "성과 중심" | "스토리텔링";
  autoScope: { roles: boolean; companies: boolean; keywords: string[] };
  notion: { connected: boolean; workspace: string };
  email: { connected: boolean; address: string };
  plan: "Free" | "Pro";
  avatar?: string;
}

export interface UserData extends EngineState {
  documents: CareerDocument[];
  calendar: CalendarEvent[];
  resumes: Resume[];
  interviewRecords: InterviewRecord[];
  practice: PracticeSession[];
  valueAnswers: ValueAnswer[];
  valueKeywords: string[];
  valuesUseInApplications: boolean;
  fortunes: FortuneResult[];
  offers: Offer[];
  favoriteJobs: string[];
  favoriteCompanies: string[];
  monitoredJobs: string[];
  compareJobs: string[];
  chat: ChatMessage[];
  settings: Settings;
  demoResults: Record<string, ScenarioResult>;
  personalityInput: string;
  onboarded: boolean;
  checklist90: Record<string, boolean>;
  interviewChecklist: Record<string, boolean>;
  /**
   * 자기소개서 문항 하나 = 한 줄. 같은 회사(companyId)의 문항들이 한 자기소개서다.
   * 뒤의 값들은 예전에 저장된 데이터에는 없을 수 있다.
   */
  coverLetters: {
    id: string; companyId: string; question: string; limit: number; text: string; updatedAt: string;
    jobId?: string; basis?: "withSpace" | "withoutSpace"; kind?: string; projectId?: string; notes?: Record<string, string>; order?: number;
    /** 직접 입력한 회사·직무 (기업 분석 목록에 없을 때). companyId는 'custom:회사명' */
    companyName?: string; jobTitle?: string; roleKey?: RoleKey; need?: string;
    /** 이 문항에 문단마다 소제목을 넣을지 */
    headlines?: boolean;
    /** 이 문항에 쓸 프로젝트 여러 개 (앞에서부터 초안에 씀) */
    projectIds?: string[];
    /** projectIds를 AI가 골랐는지 (다시 작성할 때 새로 고른다) */
    autoPicked?: boolean;
    /** 직접 붙여넣은 공고(JD) 본문 */
    jdText?: string;
  }[];
  /** 직무 탐색 > 분석 기록 (예전에 저장된 데이터에는 없을 수 있다) */
  jobHistory?: JobRecord[];
  /** 나와의 적합도 › 객관적 준비사항: 사용자가 직접 고친 현재 수준 (항목 id → 1~5) */
  skillLevels?: Record<string, number>;
  /** 내 경험 · 'AI가 방금 읽었어요' 카드 (자료 하나를 읽은 결과) */
  readResults?: ReadResult[];
}

function seedUser(userId: string): UserData {
  const engine = buildSeedState(userId);
  const user = USERS.find((u) => u.id === userId)!;
  const now = new Date().toISOString();
  const baseHtml = buildBaseResumeHtml(engine.profile, user.name, engine.projects);
  const v0: ResumeVersion = { id: uid("ver"), label: "원본 (업로드 문서 기준)", createdAt: "2026-11-20T21:20:00+09:00", html: baseHtml, source: "원본" };
  return {
    ...engine,
    documents: DOCUMENTS.filter((d) => d.userId === userId),
    calendar: CALENDAR.filter((c) => c.userId === userId),
    resumes: [
      { id: `resume-${userId}-master`, userId, title: "마스터 경력기술서", kind: "경력기술서", html: baseHtml, updatedAt: now, versions: [v0] },
      ...(userId === "dara" ? [
        { id: `resume-${userId}-lg`, userId, title: "LG전자 TVOD 제휴마케팅 경력기술서", kind: "경력기술서" as const, jobId: "lg-tvod", applicationId: "app-dara-lg-tvod", html: baseHtml, updatedAt: now, versions: [v0] },
        // 일관성 경보 데모: 토스에 낸 지원서에는 같은 프로젝트 수치가 다르게 적혀 있다 (원본은 +38%)
        (() => { const html = baseHtml.replace("TVOD 매출 +38%", "TVOD 매출 +45%"); return { id: `resume-${userId}-toss`, userId, title: "토스 PM 경력기술서 (제출본)", kind: "경력기술서" as const, jobId: "toss-pm", applicationId: "app-dara-toss-pm", html, updatedAt: "2026-12-05T10:00:00+09:00", versions: [{ ...v0, id: uid("ver"), label: "토스 제출본", html }] }; })(),
      ] : []),
    ],
    interviewRecords: INTERVIEW_RECORDS.filter((r) => r.userId === userId),
    practice: [],
    valueAnswers: userId === "dara" ? Object.entries(DEMO_VALUE_ANSWERS).map(([k, v]) => ({ qid: Number(k), answer: v, updatedAt: now })) : [],
    valueKeywords: [],
    valuesUseInApplications: false,
    fortunes: [],
    offers: userId === "dara" ? OFFERS : [],
    favoriteJobs: userId === "dara" ? ["lg-tvod", "samsung-gbs"] : [],
    favoriteCompanies: userId === "dara" ? ["lg", "naver"] : [],
    monitoredJobs: userId === "dara" ? ["lg-tvod", "naver-ai-svc", "samsung-gbs"] : ["lg-tvod"],
    compareJobs: [],
    chat: [],
    settings: {
      notifications: { action: true, hold: true, schedule: true, email: false, push: true },
      aiTone: "기본(상황별)", writingStyle: "성과 중심",
      autoScope: { roles: true, companies: true, keywords: ["제휴", "플랫폼", "TVOD"] },
      notion: { connected: false, workspace: "" }, email: { connected: false, address: "" }, plan: "Pro",
    },
    demoResults: {},
    personalityInput: "",
    onboarded: userId !== "seoyun",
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
  login: (userId: string, guest?: boolean) => void;
  logout: () => void;
  switchUser: (userId: string) => void;
  resetUser: (userId?: string) => void;
  resetAll: () => void;
  update: (fn: (d: UserData) => Partial<UserData>) => void;
  // 엔진
  ingest: (e: JobEvent) => ReturnType<typeof processEvent>;
  approveRequest: (id: string, opts?: { choices?: Record<string, string> }) => ReturnType<typeof engineApprove> & { effect?: string };
  rejectRequest: (id: string) => boolean;
  snoozeRequest: (id: string) => void;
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

export const useData = create<DataState>()(
  persist(
    (set, get) => ({
      currentUserId: "dara",
      isGuest: true,
      loggedIn: false,
      byUser: {},
      hydrated: false,
      setHydrated: () => set({ hydrated: true }),
      login: (userId, guest = false) => set((s) => ({ currentUserId: userId, isGuest: guest, loggedIn: true, byUser: s.byUser[userId] ? s.byUser : { ...s.byUser, [userId]: seedUser(userId) } })),
      logout: () => set({ loggedIn: false }),
      switchUser: (userId) => set((s) => ({ currentUserId: userId, byUser: s.byUser[userId] ? s.byUser : { ...s.byUser, [userId]: seedUser(userId) } })),
      resetUser: (userId) => set((s) => ({ byUser: { ...s.byUser, [userId ?? s.currentUserId]: seedUser(userId ?? s.currentUserId) } })),
      resetAll: () => set((s) => ({ byUser: { [s.currentUserId]: seedUser(s.currentUserId) } })),
      update: (fn) => set((s) => mutateUser(s, fn)),
      ingest: (e) => {
        const s = get();
        const d = s.byUser[s.currentUserId] ?? seedUser(s.currentUserId);
        const r = processEvent(d, { ...e, userId: s.currentUserId });
        set((st) => mutateUser(st, () => r.state));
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
      snoozeRequest: (id) => set((st) => mutateUser(st, (d) => ({ approvals: engineSnooze(d, id).approvals }))),
      moveApplication: (appId, stage) => {
        const s = get();
        const d = s.byUser[s.currentUserId];
        const app = d.applications.find((a) => a.id === appId);
        if (!app || app.stage === stage) return null;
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
          const versions = versionLabel ? [{ id: uid("ver"), label: versionLabel, createdAt: now, html, source }, ...r.versions].slice(0, 40) : r.versions;
          return { ...r, html, updatedAt: now, versions };
        }),
      }))),
      markRead: (id) => set((st) => mutateUser(st, (d) => ({ notifications: d.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) }))),
    }),
    {
      name: "ss-data-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ currentUserId: s.currentUserId, isGuest: s.isGuest, loggedIn: s.loggedIn, byUser: s.byUser }),
      onRehydrateStorage: () => (state) => { state?.setHydrated(); },
    },
  ),
);

/** 현재 사용자 데이터 (없으면 시드) */
export function useMe() {
  const id = useData((s) => s.currentUserId);
  const d = useData((s) => s.byUser[s.currentUserId]);
  const user = USERS.find((u) => u.id === id)!;
  return { user, data: d, userId: id };
}

export function ensureSeed() {
  const s = useData.getState();
  if (!s.byUser[s.currentUserId]) useData.setState({ byUser: { ...s.byUser, [s.currentUserId]: seedUser(s.currentUserId) } });
}

/** 앱 셸 내부 전용: 데이터가 보장된 현재 사용자 */
export function useUserData() {
  const { user, data, userId } = useMe();
  return { user, d: data as UserData, userId };
}
