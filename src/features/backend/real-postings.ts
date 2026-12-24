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

const key = (url: string) => JSON.stringify(parseJobUrl(url));

/** 같은 공고로 등록된 것. 주소 모양이 달라도(회사 페이지·채용 사이트) 보드와 번호가 같으면 같은 공고다. */
export function realPostingOf(state: BackendState | null, url: string): RealPosting | undefined {
  return parseJobUrl(url) ? state?.real_postings?.find((p) => key(p.url) === key(url)) : undefined;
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
