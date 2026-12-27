"use client";
import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { COMPANIES } from "@/mocks/companies";
import { useSiteAi, hasSavedAi, type SiteAi } from "@/features/site-ai/use-site-ai";
import type { Company } from "@/types";
import { companyFrom, isCorpCode, loadDart, mainStatement, NO_NOTE, type CompanyReading, type DartCompany, type DartFinance, type DartOverview } from "./data";

async function live<T>(path: string): Promise<T> {
  const response = await fetch(`/api/backend/dart/${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}
/** 502는 서버가 잠에서 깨는 중일 수 있어 조금 뒤에 다시 부른다. 키가 없으면(503) 저장한 자료로 충분하다 */
const again = { retry: (count: number, error: Error) => error.message === "502" && count < 3, retryDelay: 15_000, staleTime: 10 * 60_000 };
const WHY: Record<string, string> = { "429": "오늘은 새 회사를 더 불러올 수 없어요. 내일 다시 찾아 주세요.", "503": "지금은 DART에 연결되어 있지 않아요." };

export interface CompanyState {
  /** 이름과 색 같은 기본 정보. 갖춰 두지 않은 회사는 DART의 답이 온 뒤에 생긴다 */ c?: Company;
  /** DART에 없는 회사 */ missing: boolean;
  data?: DartCompany; failed: boolean; /** 못 불러온 까닭 */ why?: string; /** 지금 DART에서 받은 자료인지 */ live: boolean; retry: () => void;
  /** 갖춰 두지 않은 회사의 보고서를 AI가 읽는 일. 갖춰 둔 회사는 이미 정리해 두어서 쓰지 않는다 */ ai: SiteAi<CompanyReading>; asked: boolean; read: () => void;
}

/**
 * 기업 분석 화면의 회사 하나.
 * 갖춰 둔 12곳은 저장한 자료를 먼저 보여 주고, DART에서 지금 받은 공시와 재무가 오면 바꾼다. 그 밖의 회사(DART 고유번호)는 모두 지금 받는다.
 */
export function useCompany(id: string): CompanyState {
  const ours = COMPANIES.find((x) => x.id === id), outside = !ours && isCorpCode(id), known = !!ours || outside;
  const saved = useQuery({ queryKey: ["dart", id], queryFn: () => loadDart(id), enabled: !!ours, staleTime: Infinity });
  const now = useQuery({ queryKey: ["dart-now", id], queryFn: () => live<DartOverview>(id), enabled: known, ...again });
  const finance = useQuery({ queryKey: ["dart-finance", id], queryFn: () => live<DartFinance>(`${id}/finance`), enabled: known, ...again });

  // AI가 정리한 글: 다른 사람이 이미 정리했거나 이 브라우저에 있으면 바로, 아니면 단추를 눌렀을 때
  const [pressed, setPressed] = React.useState(false);
  const report = outside ? now.data?.report : null, shared = now.data?.read;
  const body = { company: id };
  const asked = !!report && !shared && (pressed || hasSavedAi("company", body, report.no));
  const ai = useSiteAi<CompanyReading>("company", asked ? body : null, 0, report?.no);

  const years = finance.data?.["연결"]?.years.length ?? 0;
  let data: DartCompany | undefined;
  if (ours) data = saved.data && {
    ...saved.data, noted: true,
    ...(now.data && { fetchedAt: now.data.fetchedAt, profile: now.data.profile, employees: now.data.employees ?? saved.data.employees, disclosures: now.data.disclosures }),
    ...(finance.data && years >= saved.data.finance["연결"].years.length && { finance: finance.data }),
  };
  else if (now.data && finance.data) {
    const made = shared ?? ai.data;
    data = { id, ...now.data, report: now.data.report ?? null, finance: finance.data, noted: !!made, note: made?.note ?? NO_NOTE, segments: made?.segments ?? null, rnd: made?.rnd ?? [], filings: {} };
  }
  const error = outside ? now.error ?? finance.error : null;
  return {
    c: ours ?? (now.data ? companyFrom(id, now.data.profile) : undefined), missing: !known || error?.message === "404",
    data, failed: outside ? !!error : saved.isError, why: error ? WHY[error.message] : undefined, live: !!now.data,
    retry: () => void (outside ? Promise.all([now.isError && now.refetch(), finance.isError && finance.refetch()]) : saved.refetch()),
    ai, asked, read: () => setPressed(true),
  };
}

/** 이 회사의 대표 재무제표(연결, 없으면 별도) */
export const statementOf = (data: DartCompany) => mainStatement(data.finance);

export interface FoundCompany { id: string; name: string; stockCode: string }
/** DART에 자료를 낸 모든 회사에서 이름으로 찾기. 입력을 멈추면 부른다 */
export function useCompanySearch(text: string) {
  const wanted = text.trim().slice(0, 40);
  const [word, setWord] = React.useState(wanted);
  React.useEffect(() => { const timer = setTimeout(() => setWord(wanted), 350); return () => clearTimeout(timer); }, [wanted]);
  const on = word.length >= 2 && wanted.length >= 2;
  const found = useQuery({ queryKey: ["dart-search", word], queryFn: () => live<{ companies: FoundCompany[] }>(`search?q=${encodeURIComponent(word)}`), enabled: on, placeholderData: keepPreviousData, ...again });
  return { on, companies: on ? found.data?.companies : undefined, loading: on && (found.isFetching || word !== wanted), failed: on && found.isError, retry: () => void found.refetch() };
}
