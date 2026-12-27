/**
 * 기업 검색에 보이는 회사 목록. 갖춰 둔 회사, 내가 찾아서 연 회사, 별표한 회사를 모두 같은 모양으로 만든다 (12/28 다라).
 * 찾아서 연 회사의 숫자는 이 브라우저의 내 자료(foundCompanies)에만 남고, 다른 사람에게는 보이지 않는다.
 */
import { COMPANIES } from "@/mocks/companies";
import { colorOf, DART_INDEX, isCorpCode, NAMED, summaryFrom, type DartCompany, type DartSummary } from "./data";
import type { Company } from "@/types";

/** 내가 열어 본 회사 하나 */
export interface FoundCompanyCard { name: string; nameEn: string; industry: string; at: string; dart: DartSummary }
/** 목록 한 칸. dart가 없으면 아직 숫자를 불러오지 않은 회사다 */
export interface CompanyCardInfo { id: string; name: string; nameEn: string; industry: string; color: string; dart?: DartSummary; stockCode?: string }
interface Mine { favoriteCompanies: string[]; companyNames?: Record<string, string>; foundCompanies?: Record<string, FoundCompanyCard> }
const KEEP = 24;

/** 순서: 별표한 회사, 최근에 찾아서 연 회사, 갖춰 둔 회사 */
export function companyCards(mine: Mine): CompanyCardInfo[] {
  const saved: CompanyCardInfo[] = DART_INDEX.flatMap((dart) => {
    const c = COMPANIES.find((x) => x.id === dart.id), named = NAMED[dart.id];
    return c ? [{ id: c.id, name: c.name, nameEn: c.nameEn, industry: c.industry as string, color: c.color, dart }]
      : named ? [{ id: dart.id, ...named, nameEn: "", color: colorOf(dart.id), dart }] : [];
  });
  const found = Object.entries(mine.foundCompanies ?? {}).filter(([id]) => !saved.some((x) => x.id === id))
    .sort((a, b) => b[1].at.localeCompare(a[1].at)).map(([id, { name, nameEn, industry, dart }]) => ({ id, name, nameEn, industry, color: colorOf(id), dart }));
  const all = [...found, ...saved];
  const starred = mine.favoriteCompanies.flatMap((id): CompanyCardInfo[] => {
    const known = all.find((x) => x.id === id), name = mine.companyNames?.[id];
    return known ? [known] : isCorpCode(id) && name ? [{ id, name, nameEn: "", industry: "", color: colorOf(id) }] : [];
  });
  return [...starred, ...all.filter((x) => !starred.some((s) => s.id === x.id))];
}

/** 이름, 영어 이름, 제품으로 찾기. 띄어쓰기와 대소문자는 가리지 않는다 */
export function matchCompany(c: CompanyCardInfo, q: string) {
  const flat = (text: string) => text.toLowerCase().replace(/\s/g, "");
  return !flat(q) || flat([c.name, c.nameEn, ...(c.dart?.products ?? [])].join("|")).includes(flat(q));
}

/** 찾아서 연 회사를 기억한다. 바뀐 것이 없으면 그대로 돌려준다 */
export function rememberCompany(before: Record<string, FoundCompanyCard> = {}, c: Pick<Company, "id" | "name" | "nameEn" | "industry">, data: DartCompany, at = new Date().toISOString()): Record<string, FoundCompanyCard> {
  const dart = summaryFrom(data), old = before[c.id];
  if (old && JSON.stringify(old.dart) === JSON.stringify(dart)) return before;
  const next = { ...before, [c.id]: { name: c.name, nameEn: c.nameEn, industry: c.industry, at, dart: { ...dart, summary: dart.summary || old?.dart.summary || "" } } };
  return Object.fromEntries(Object.entries(next).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, KEEP));
}
