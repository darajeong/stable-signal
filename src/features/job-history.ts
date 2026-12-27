/**
 * 직무 탐색 > 관심 공고(저장한 것) · 공고 직접 분석의 '이어서 보기'.
 * 공고 분석(JD 직접 입력)과 공고 검색에서 연 공고를 기록해 두고, 다시 열면 바로 직무 체험으로 들어간다.
 * - 같은 공고(같은 JD 본문, 같은 공고 id)는 한 줄로 합치고 맨 위로 올린다.
 * - 저장하지 않은 기록은 최근 30개만 남긴다.
 * - 공고 검색의 공고는 '저장' = 기존 관심 공고(favoriteJobs)와 같은 것으로 본다.
 */
import type { RoleKey } from "@/types";
import { hashString } from "@/lib/utils";

export interface JobRecord {
  id: string;
  kind: "catalog" | "custom";
  /** 어디서 분석했는지: 공고 검색에서 연 공고(search) / 공고 직접 분석 화면(direct). 예시 공고처럼 catalog여도 직접 분석이면 direct */
  via?: "search" | "direct";
  jobId?: string;
  companyName: string;
  title: string;
  roleKey: RoleKey;
  /** JD 직접 입력 본문 (다시 열 때 그대로 분석) */
  text?: string;
  segment: "신입" | "경력";
  source?: { source: string; url: string; company?: string };
  filename?: string;
  at: string;
  saved: boolean;
  requiredMet: number;
  requiredTotal: number;
  /** 메일에 적힌 회사와 제목만 아는 공고. 공고 글을 넣으면 그 공고로 바뀐다(my-posting.ts putRecord). picks: 메일과 비교할 때 맞았던 내 프로젝트 */
  brief?: { picks: { id: string; why: string }[] };
}

export const MAX_RECENT = 30;

export const recordId = (input: { jobId?: string; text?: string }) =>
  input.jobId ? `j-${input.jobId}` : `c-${hashString((input.text ?? "").trim().slice(0, 6000)).toString(36)}`;

/** 기록을 넣거나 갱신한다. 저장 여부는 예전 값을 지킨다. */
export function upsertRecord(list: JobRecord[] | undefined, rec: Omit<JobRecord, "saved"> & { saved?: boolean }): JobRecord[] {
  const prev = (list ?? []).find((r) => r.id === rec.id);
  const next: JobRecord = { ...prev, ...rec, saved: rec.saved ?? prev?.saved ?? false };
  const rest = (list ?? []).filter((r) => r.id !== rec.id);
  const merged = [next, ...rest];
  let unsaved = 0;
  return merged.filter((r) => r.saved || ++unsaved <= MAX_RECENT);
}

export function setSaved(list: JobRecord[] | undefined, id: string, saved: boolean): JobRecord[] {
  return (list ?? []).map((r) => (r.id === id ? { ...r, saved } : r));
}

export function removeRecord(list: JobRecord[] | undefined, id: string): JobRecord[] {
  return (list ?? []).filter((r) => r.id !== id);
}
