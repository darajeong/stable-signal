/**
 * 공고에 적힌 회사 이름 → 기업 검색에 있는 회사 (12/23).
 * 'Coupang', '쿠팡(주)', '주식회사 쿠팡'은 모두 쿠팡이다. '쿠팡이츠', '카카오뱅크'처럼 이름이 이어지는 다른 회사는 같은 회사로 보지 않는다.
 */
import { COMPANIES } from "@/mocks/companies";
import { dartSummary, shortWon } from "@/features/dart/data";
import type { Company } from "@/types";

/** 공고에 자주 적히는 다른 이름 */
const ALIASES: Record<string, string[]> = {
  lg: ["엘지전자"], samsung: ["samsung"], naver: ["네이버㈜", "naver corporation"], hyundai: ["현대차", "hyundai motor company", "hyundai"], skhynix: ["에스케이하이닉스"],
  cjenm: ["씨제이이엔엠"], toss: ["비바리퍼블리카", "toss"], daangn: ["당근마켓", "karrot"], baemin: ["우아한형제들", "배민", "baemin", "woowahan"],
};
const plain = (name: string) => name.toLowerCase().replace(/주식회사|\(주\)|㈜|\b(?:inc|corp|corporation|co|ltd|llc)\b\.?/g, "").replace(/[\s.,·_-]/g, "");

export function findCompany(name?: string): Company | undefined {
  const key = plain(name ?? "");
  return key ? COMPANIES.find((c) => [c.name, c.nameEn, ...(ALIASES[c.id] ?? [])].some((x) => plain(x) === key)) : undefined;
}

/** 직접 넣은 실제 공고에 붙이는 회사 자료: 금융감독원 DART에서 받은 것만 쓴다 (예시 회사 자료는 섞지 않는다) */
export function dartFacts(id?: string) {
  const row = id ? dartSummary(id) : undefined;
  const year = row?.years[row.years.length - 1];
  if (!row) return null;
  const kind = row.market === "비상장" ? "비상장 기업" : (row.employees ?? 0) >= 1000 ? "상장 대기업" : "상장 기업";
  const size = row.employees ? `직원 ${row.employees.toLocaleString()}명` : year && `${year.year}년 매출 ${shortWon(year.revenue)}원`;
  return { summary: row.summary, products: row.products, form: [kind, size].filter(Boolean).join(" · ") };
}
export function dartInfo(id?: string): string {
  const f = dartFacts(id);
  return f ? `소개: ${f.summary}\n제품·서비스: ${f.products.join(", ")}\n조직 형태: ${f.form}\n출처: 금융감독원 DART` : "";
}
