/**
 * 화면의 AI 기능(backend/app/site_ai.py) 부르기.
 * 서버가 자고 있으면 깨운 뒤 한 번 더 부른다. ai=false(모델 없음)나 실패면 화면은 규칙으로 만든 기본 결과를 보여 주고 'AI' 표시를 붙이지 않는다.
 */
import { api, BackendError, wakeBackend } from "@/features/backend/client";
import { fullPart } from "@/features/job-import/tidy";
import { companyDoc, type RagDoc } from "@/features/rag/docs";
import type { RagEvidence } from "@/features/rag/client";
import type { CareerProfile, DocKind, InterviewQuestion, Interviewer, InterviewType, JobVersion, Project, RoleLine } from "@/types";
import { useData, type Settings } from "@/stores/data";
import { hashString } from "@/lib/utils";

export interface AiPosting { company: string; title: string; company_info?: string; responsibilities: string[]; required: string[]; preferred: string[]; text?: string }

/** 지원 전에 준비할 것. numbers는 필수부터 우대까지 이어 센 요건 순서(0부터) */
export interface NeedAi { name: string; numbers: number[]; why: string; /** 경험이 있을 때 지원서에 보여 줄 것 */ prepare: string; /** 경험이 없을 때 지금 시작할 것 */ start: string }
/** 하게 될 일. numbers는 주요 업무 순서(0부터) */
export interface WorkAi { name: string; numbers: number[]; scene: string; result: string }
export interface AboutAi { industry: string; form: string; services: string; customers: string; team: string; terms: string; steps: string }
/** short는 필수부터 우대까지 요건마다 줄인 이름(빈 글이면 원문을 줄여 쓴다). must·plus·short·works·about은 12/23에 생겼다. 서버가 아직 옛 버전이면 없다 */
export interface GlanceAi { overview: string; why: string; short?: string[]; about?: AboutAi; competencies: { label: string; weight: number }[] }
export interface NeedsAi { must?: NeedAi[]; plus?: NeedAi[] }
export interface WorksAi { tasks: string[]; works?: WorkAi[]; skills: string[]; tools: string[] }
export interface StrategyAi { resume: string; portfolio: string; interview: string; refs: RagEvidence[] }
export interface ResumeAi {
  focus: { label: string; quote: string; must: boolean; status: "있음" | "약함" | "없음"; note: string; projects: string[] }[];
  edits: { type: "변경" | "추가" | "삭제"; block: string; after: string; reason: string; quote: string; focus: number; refs: RagEvidence[] }[];
  order: string[];
}
/** order는 보낸 순서의 번호(0부터) */
export interface TodayAi { order: number[]; line: string }
export interface PicksAi { picks: { id: string; reason: string }[] }
export interface CoverAi { answer: string; unverified: string[]; unsupported: string[] }
export interface ReadAi {
  /** 내용을 보고 고른 자료 종류. 12/27에 생겼다 */ kind?: DocKind;
  projects: (Pick<Project, "name" | "org" | "purpose" | "problem" | "process" | "role" | "outcome" | "quantitative" | "tools"> & { start: string; end: string; /** 12/27에 생겼다. 서버가 아직 옛 버전이면 없다 */ roles?: RoleLine[]; knowledge?: string[]; /** 보낸 이름 목록에서 같은 경험의 순서(0부터), 없으면 -1 */ same?: number; /** same이 가리키는 내 프로젝트 */ sameId?: string })[];
  profile: Pick<CareerProfile, "totalYears" | "currentCompany" | "currentRole" | "skills" | "certificates" | "languages" | "awards" | "strengths">;
}
export interface QuestionAi {
  question: string; type: InterviewType; interviewer: Interviewer; intent: string; about: "공고" | "기업" | "자기소개서" | "경력" | "프로필"; basis: string;
  refs: RagEvidence[]; followUps: string[]; avoid: string[]; keywords: string[]; difficulty: InterviewQuestion["difficulty"];
}
export interface QuestionsAi { questions: QuestionAi[] }
export interface AnswerAi { s20: string; s30: string; m1: string; m2: string; star: Record<"S" | "T" | "A" | "R", string>; keywords: string[]; refs: RagEvidence[] }
export interface FeedbackAi { score: number; feedback: string[]; followUp: string }
/** 직무가 보는 지표. posted면 공고에서 바로 나온 것 */
export interface KpiAi { kpis: { name: string; why: string; posted: boolean }[] }
/** 공고가 찾는 것과, 거기에 맞는 내 프로젝트. projects와 picks의 id는 보낸 프로젝트의 id */
export interface MatchAi { points: { label: string; quote: string; projects: string[] }[]; kpis: string[]; picks: { id: string; why: string }[] }
/** 경력기술서의 프로젝트 하나. questions와 tips는 문서에 넣지 않는다 */
export interface SheetAi {
  name: string; /** 한 줄에 하나씩 */ outcome: string; /** outcome의 줄마다 결과에 해당하는 부분 */ result: string; roles: RoleLine[]; tools: string[]; knowledge: string[];
  kpi: string; fit: "높음" | "보통" | "낮음"; fit_note: string;
  questions: { about: string; question: string }[]; tips: { kind: string; text: string }[];
  /** 내 자료에서 확인하지 못한 말 */ doubt: string[];
}
/** 여러 자료에서 찾아 하나로 정리한 이력. differs는 자료마다 다르게 적힌 값, check는 넣기 전에 사용자에게 물을 말 */
interface HistoryRow { name: string; start: string; end: string; sources: string[]; differs: { field: string; values: string[] }[]; check: string }
export interface HistoryAi {
  schools: (HistoryRow & { level: string; major: string; gpa: string; scale: string })[];
  companies: (HistoryRow & { team: string })[];
  courses: (HistoryRow & { status: string })[];
  /** 자격증·활동·기술. 전에 찾아 둔 것에는 없다 */
  certificates?: (Omit<HistoryRow, "start" | "end"> & { issuer: string; date: string })[];
  activities?: HistoryRow[];
  skills?: { name: string; items: string[]; sources: string[] }[];
}
/** 그림이나 스캔 PDF에서 읽은 글자 */
export interface OcrAi { text: string }
/** 공고 글을 회사·제목과 직무별 업무·필수·우대로 나눈 것. 직무가 하나면 positions도 하나다 */
export interface PostingSortAi { company: string; title: string; positions: { name: string; responsibilities: string[]; required: string[]; preferred: string[] }[] }
/** 적은 글에서 찾은 강점과 보완할 점. quote는 내가 적은 글 그대로, projects는 보낸 프로젝트의 id */
interface TraitRow { name: string; quote: string; work: string; letter: string; interview: string }
export interface TraitsAi { strengths: (TraitRow & { projects: string[] })[]; weaknesses: (TraitRow & { risk: string; improve: string })[]; questions: string[] }
export interface FortuneAi { summary: string; career: string; interview: string; caution: string; mission: string }

/** 부르는 주소. 운세는 형준이 만든 주소(backend/app/fortune.py)를 그대로 쓴다 */
export type SiteAiTask = "posting" | "sort" | "preview" | "strategy" | "resume" | "picks" | "cover" | "read" | "questions" | "answer" | "feedback" | "today" | "ocr" | "filing" | "company" | "fortune" | "kpi" | "match" | "sheet" | "history" | "traits";
type Reply<T> = { ai: boolean } & T;

/** 환경설정의 문서 작성 스타일 → 서버 이름(backend/app/models.py STYLES). 자기소개서와 경력기술서에만 보낸다 */
export const STYLES: Record<Settings["writingStyle"], string> = { "간결형": "short", "성과 중심": "result", "스토리텔링": "story" };
export function styleHeader(task: SiteAiTask, style?: Settings["writingStyle"]): Record<string, string> | undefined {
  return style && STYLES[style] && (task === "cover" || task === "resume") ? { "x-style": STYLES[style] } : undefined;
}
const post = <T>(task: SiteAiTask, body: unknown) => {
  const s = useData.getState();
  return api<Reply<T>>(task === "fortune" ? "fortune" : `ai/${task}`, { method: "POST", body, headers: styleHeader(task, s.byUser[s.currentUserId]?.settings.writingStyle) });
};

/** AI 결과. 모델이 꺼져 있으면 null. again이 false면 서버를 깨우기만 하고 오류를 그대로 알린다(부르는 쪽이 글을 나눠 다시 보낼 때) */
export async function siteAi<T>(task: SiteAiTask, body: unknown, onWaking?: () => void, again = true): Promise<T | null> {
  let reply: Reply<T>;
  try {
    reply = await post<T>(task, body);
  } catch (error) {
    // 502는 '서버가 자는 중'일 수도, 'AI가 완성하지 못함'일 수도 있다. 서버가 깨어 있으면 바로 한 번만 다시 부르게 된다
    if (!(error instanceof BackendError) || (error.status !== 502 && error.status !== 504)) throw error;
    await wakeBackend(onWaking);
    if (!again) throw error;
    reply = await post<T>(task, body);
  }
  return reply.ai ? reply : null;
}

export function siteAiError(error: unknown): string {
  if (error instanceof BackendError && error.status === 429) return error.message;
  if (error instanceof BackendError && error.status === 422) return "보낼 글이 너무 길어서 AI가 읽지 못했어요.";
  return "지금은 AI에 연결하지 못했어요.";
}

const lines = (list: string[], max = 400) => list.map((t) => t.trim().slice(0, max)).filter(Boolean).slice(0, 30);

export function postingOf(o: { companyName: string; title: string; version: Pick<JobVersion, "responsibilities" | "required" | "preferred">; companyId?: string; /** 예시 회사 자료 대신 보낼 글 */ companyInfo?: string; text?: string }): AiPosting {
  return {
    company: o.companyName.slice(0, 100), title: o.title.slice(0, 200), company_info: o.companyInfo ?? ((o.companyId && companyDoc(o.companyId)?.text) || ""),
    responsibilities: lines(o.version.responsibilities), required: lines(o.version.required.map((r) => r.text)), preferred: lines(o.version.preferred.map((r) => r.text)),
    text: fullPart(o.text ?? "").trim().slice(0, 8000),
  };
}

/** 올린 자료를 보내기 전에 전화번호·이메일·주민등록번호와, 이름표가 붙은 생년월일·성별을 가린다 */
export const hidePersonal = (text: string) => text
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[이메일]")
  .replace(/\d{6}\s?-\s?[1-8]\d{6}/g, "[주민등록번호]")
  .replace(/(?:\+82[\s.-]?|0)1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/g, "[전화번호]")
  .replace(/\b0\d{1,2}[.-]\d{3,4}[.-]\d{4}\b/g, "[전화번호]")
  .replace(/((?:DOB|Date of Birth|생년월일|생일)\s*[:：]?\s*)\d{2,4}\s?[.\-/년]\s?\d{1,2}\s?[.\-/월]\s?\d{1,2}일?/gi, "$1[생년월일]")
  .replace(/((?:Gender|성별)\s*[:：]\s*)(?:Female|Male|여성?|남성?)/gi, "$1[성별]");

const SOURCE = { 공고: "채용공고", 기업: "기업 사업 방향", 자기소개서: "개인 경력기술서", 경력: "개인 경력기술서", 프로필: "내 프로필" } as const;
const TAG = { 공고: "공고 기반", 기업: "기업 전략 기반", 자기소개서: "자기소개서 기반", 경력: "프로젝트 기반", 프로필: "내 프로필 기반" } as const;
export type AiQuestion = InterviewQuestion & { source: string; ai: true; projectName?: string };

/** 서버가 만든 질문 → 화면이 쓰는 질문 모양 */
export function toQuestions(result: QuestionsAi, o: { companyId?: string; projects: Pick<Project, "id" | "name">[] }): AiQuestion[] {
  return result.questions.map((q) => {
    const project = q.refs.map((r) => o.projects.find((p) => p.id === r.doc_id)).find(Boolean);
    return {
      id: `ai-${hashString(q.question).toString(36)}`, ai: true, source: TAG[q.about], type: q.type, interviewer: q.interviewer, question: q.question, intent: q.intent,
      basis: [{ kind: SOURCE[q.about], text: q.basis }, ...q.refs.map((r) => ({
        kind: r.kind === "프로필" ? "내 프로필" as const : "개인 경력기술서" as const, text: `${r.title} · ${r.text}`,
        href: o.projects.some((p) => p.id === r.doc_id) ? `/career/experience?open=${encodeURIComponent(r.doc_id)}#project-archive` : undefined,
      }))],
      companyId: o.companyId, projectId: project?.id, projectName: project?.name, followUps: q.followUps, avoid: q.avoid, keywords: q.keywords, difficulty: q.difficulty,
    };
  });
}

/** 자기소개서·경력기술서처럼 프로젝트가 아닌 내 글 */
export const textDoc = (id: string, title: string, text: string): RagDoc => ({ id, kind: "지원서", title, text: text.trim().slice(0, 5000) });
