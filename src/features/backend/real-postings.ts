/**
 * 실제 공고를 시그에게 맡기기 (backend/app/real_postings.py).
 * 서버가 공개 채용 API에서 공고를 읽어 버전으로 쌓고, 예시 공고와 같은 판단·글쓰기를 거친다.
 */
import { parseJobUrl } from "@/features/job-import/parse";
import { api, type BackendRun, type BackendState, type RealPosting } from "./client";
import { exampleTitle } from "./demo-events";

/** 처음 / 새 버전(글자가 달라짐) / 그대로 / 내려감(회사 채용 목록에서 사라짐) */
export type Found = "처음" | "새 버전" | "그대로" | "내려감";

/** 공고를 읽어 관심 공고로 등록한다. 이미 등록한 공고면 다시 읽어 달라졌는지 알려 준다. */
export const readRealPosting = (userId: string, url: string) =>
  api<RealPosting & { found: Found }>("postings/real", { method: "POST", body: { user_id: userId, url } });

/** 변경 알림 켜기: 등록하고, 서버가 매일 아침 다시 읽는다. 로그인한 계정만 */
export const watchReal = (userId: string, url: string) =>
  api<RealPosting & { found: Found }>("postings/real", { method: "POST", body: { user_id: userId, url, watch: true } });
export const unwatchReal = (jobId: string) => api<{ ok: boolean }>(`postings/real?job_id=${encodeURIComponent(jobId)}`, { method: "DELETE" });

const key = (url: string) => JSON.stringify(parseJobUrl(url));
/** 주소 모양이 달라도(회사 페이지·채용 사이트) 보드와 번호가 같으면 같은 공고다 */
export const samePosting = (a: string, b: string) => !!parseJobUrl(a) && key(a) === key(b);

/** 같은 공고로 등록된 것 */
export function realPostingOf(state: BackendState | null, url: string): RealPosting | undefined {
  return state?.real_postings?.find((p) => samePosting(p.url, url));
}

/** 이 공고에서 보여 줄 실행: 가장 최근 것. 같은 버전을 다시 보내 조용히 넘어간 기록은 건너뛴다. */
export function realRunOf(state: BackendState | null, posting?: RealPosting): BackendRun | undefined {
  return state?.runs.find((r) => r.job_id === posting?.job_id && r.result.decision?.reason_code !== "DUPLICATE_EVENT");
}

/** 실행 이름. 실제 공고는 회사와 공고 제목, 예시는 쉬운 이름 */
export function runTitle(state: BackendState | null, run: BackendRun): string {
  const posting = state?.real_postings?.find((p) => p.job_id === run.job_id);
  return posting ? `${posting.company} · ${posting.title}` : exampleTitle(run.event_id);
}

export interface Watched { label: string; tone: "primary" | "warning" | "neutral" | "outline"; note: string; /** 승인 대기 중인 수정안이 있는지 */ waiting?: boolean }

/** 맡긴 공고의 지금 모습. 아침에 서버가 다시 읽고 판단한 결과를 짧게 말한다 */
export function watchedOf(posting: RealPosting, run?: BackendRun, now = new Date()): Watched {
  if (posting.closed) return { label: "마감", tone: "neutral", note: "회사 채용 목록에서 내려갔어요." };
  if (run?.status === "처리 중") return { label: "보는 중", tone: "primary", note: "경력과 대조하고 있어요." };
  if (!run) return { label: "맡기기 전", tone: "outline", note: "공고를 열어 시그에게 맡겨 주세요." };
  if (run.version < posting.version || run.status === "실패")
    return { label: "확인 필요", tone: "warning", note: posting.version > 1 ? "공고가 바뀌었는데 아직 판단하지 못했어요." : "판단하지 못했어요. 공고를 열어 다시 맡겨 주세요." };
  const change = run.result.changes?.[0];
  const more = (run.result.changes?.length ?? 0) - 1;
  const waiting = run.status === "승인 대기";
  const held = run.result.decision?.action === "HOLD";
  // 승인할 것이 없는 소식(보류)은 일주일만 위에 둔다
  if (change && (waiting || (held && now.getTime() - Date.parse(run.created_at) < 7 * 86_400_000)))
    return { label: "바뀜", tone: "warning", ...(waiting && { waiting }), note: `${change.kind}: ${change.after ?? change.before ?? ""}${more > 0 ? ` 외 ${more}곳` : ""}` };
  if (waiting) return { label: "승인 대기", tone: "primary", waiting, note: "준비한 수정안이 있어요." };
  if (run.result.decision?.reason_code === "NO_CAREER") return { label: "그대로", tone: "outline", note: "바뀐 곳이 없어요. 바뀌면 여기에 알려 드릴게요." };
  if (held && run.result.decision) return { label: "확인 필요", tone: "warning", note: run.result.decision.reason };
  return { label: "그대로", tone: "outline", note: run.version > 1 && run.result.decision?.action === "SILENT" ? "글이 조금 바뀌었지만 챙길 것은 없어요." : "바뀐 곳이 없어요." };
}

const seoul = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
/** "12월 25일 오전 8:02" */
export const checkedAt = (posting?: Pick<RealPosting, "checked_at">) => (posting?.checked_at ? seoul.format(new Date(posting.checked_at)) : null);
