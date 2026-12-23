"use client";
import { useQuery } from "@tanstack/react-query";
import { loadDart, type DartCompany, type DartFinance, type DartOverview } from "./data";

async function live<T>(path: string): Promise<T> {
  const response = await fetch(`/api/backend/dart/${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}
/** 502는 서버가 잠에서 깨는 중일 수 있어 조금 뒤에 다시 부른다. 키가 없으면(503) 저장한 자료로 충분하다 */
const again = { retry: (count: number, error: Error) => error.message === "502" && count < 3, retryDelay: 15_000, staleTime: 10 * 60_000 };

export interface DartState { data?: DartCompany; failed: boolean; /** 지금 DART에서 받은 자료인지 */ live: boolean; retry: () => void }

/** 저장한 자료를 먼저 보여 주고, DART에서 지금 받은 공시와 재무가 오면 바꾼다 */
export function useDart(id: string, known = true): DartState {
  const saved = useQuery({ queryKey: ["dart", id], queryFn: () => loadDart(id), enabled: known, staleTime: Infinity });
  const now = useQuery({ queryKey: ["dart-now", id], queryFn: () => live<DartOverview>(id), enabled: known, ...again });
  const finance = useQuery({ queryKey: ["dart-finance", id], queryFn: () => live<DartFinance>(`${id}/finance`), enabled: known, ...again });
  const years = finance.data?.["연결"]?.years.length ?? 0;
  const data = saved.data && {
    ...saved.data,
    ...(now.data && { fetchedAt: now.data.fetchedAt, profile: now.data.profile, employees: now.data.employees ?? saved.data.employees, disclosures: now.data.disclosures }),
    ...(finance.data && years >= saved.data.finance["연결"].years.length && { finance: finance.data }),
  };
  return { data, failed: saved.isError, live: !!now.data, retry: () => void saved.refetch() };
}
