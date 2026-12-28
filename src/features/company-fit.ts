/**
 * 로그인한 사람의 기업 궁합 (12/28 다라). 내 희망 조건과 가치관을 금융감독원 DART에 공시된 숫자와 비교한다.
 * 공시로 알 수 없는 것(조직문화, 근무 형태)은 지어내지 않고 면접에서 물어볼 질문으로 준다.
 */
import type { CareerProfile } from "@/types";
import { pctText, ratios, shortWon, type DartYear } from "@/features/dart/data";

export type Fit = "맞아요" | "달라요" | "확인 필요" | "참고";
export interface FitRow { topic: string; mine: string; company: string; fit: Fit; note?: string }
export interface FitFacts { employees: { year: number; count: number; /** 만원 */ salary: number | null } | null; address: string; years: DartYear[] }
type Wish = Pick<CareerProfile, "companySize" | "locations" | "workStyle" | "desiredSalary">;

const NONE = "정하지 않았어요", UNKNOWN = "공시에서 찾지 못했어요";
const sizeOf = (count: number) => (count >= 1000 ? "대기업" : count >= 300 ? "중견" : "스타트업");
/** '서울특별시 서초구' → '서울 서초구' */
const place = (address: string) => address.replace(/^(서울|부산|대구|인천|광주|대전|울산)(특별시|광역시)|^(세종)특별자치시|^(경기|강원|제주)(?:특별자치)?도|^(충청|전라|경상)([남북])도/, (_, a, _b, c, e, f, g) => a ?? c ?? e ?? `${({ 충청: "충", 전라: "전", 경상: "경" } as Record<string, string>)[f]}${g}`).split(/\s+/).slice(0, 2).join(" ");

export function fitRows(wish: Wish, values: string[], facts: FitFacts): FitRow[] {
  const rows: FitRow[] = [], { employees } = facts, now = facts.years.at(-1), before = facts.years.at(-2);
  const sizes = wish.companySize, plain = sizes.filter((s) => ["대기업", "중견", "스타트업"].includes(s));
  rows.push({
    topic: "기업 규모", mine: sizes.join(" · ") || NONE, company: employees ? `직원 ${employees.count.toLocaleString()}명 (${employees.year}년)` : UNKNOWN,
    fit: !sizes.length ? "참고" : !employees ? "확인 필요" : plain.includes(sizeOf(employees.count)) ? "맞아요" : plain.length === sizes.length ? "달라요" : "확인 필요",
  });
  const paid = employees?.salary ?? null, want = wish.desiredSalary;
  rows.push({
    topic: "연봉", mine: want ? `희망 ${want.toLocaleString()}만원` : NONE, company: paid ? `직원 평균 ${paid.toLocaleString()}만원 (${employees!.year}년)` : UNKNOWN,
    fit: !want ? "참고" : !paid ? "확인 필요" : paid >= want ? "맞아요" : "확인 필요", note: paid ? "전체 직원의 평균이라 내가 받을 제안과는 다를 수 있어요." : undefined,
  });
  const home = place(facts.address), near = wish.locations.filter((l) => !l.startsWith("원격"));
  rows.push({
    topic: "근무 지역", mine: wish.locations.join(" · ") || NONE, company: home ? `본사 ${home}` : UNKNOWN,
    fit: !wish.locations.length ? "참고" : home && near.some((l) => home.startsWith(l) || l.startsWith(home)) ? "맞아요" : "확인 필요", note: home ? "실제 근무지는 공고에서 확인해 주세요." : undefined,
  });
  if (now) {
    const r = ratios(now, before), last = facts.years.slice(-3), profit = last.filter((y) => y.operatingIncome > 0).length, steady = values.includes("안정성"), grow = values.find((v) => v === "성장" || v === "도전");
    rows.push({
      topic: "안정성", mine: steady ? "안정성을 중요하게 여겨요" : "가치관에 고르지 않았어요", company: `최근 ${last.length}년 가운데 ${profit}년 영업흑자 · 부채비율 ${pctText(r.debtRatio, 0)}`,
      fit: !steady ? "참고" : profit === last.length ? "맞아요" : now.operatingIncome <= 0 ? "달라요" : "확인 필요",
    });
    rows.push({
      topic: "회사의 성장", mine: grow ? `${grow}을 중요하게 여겨요` : "가치관에 고르지 않았어요", company: r.growth === null ? `매출 ${shortWon(now.revenue)}원 (${now.year}년)` : `매출 ${shortWon(now.revenue)}원, 전년보다 ${pctText(r.growth, 1, true)} (${now.year}년)`,
      fit: !grow ? "참고" : r.growth === null ? "확인 필요" : r.growth >= 5 ? "맞아요" : r.growth < 0 ? "달라요" : "확인 필요",
    });
  }
  return rows;
}

const ASK: Record<string, string> = {
  자율성: "일의 방법이나 우선순위를 담당자가 어디까지 정할 수 있나요?",
  신뢰: "팀에서 문제가 생겼을 때 어떻게 공유하고 해결하나요?",
  성장: "이 자리에서 1년 동안 새로 배우게 될 것은 무엇인가요?",
  성취: "이 자리의 성과는 어떤 지표로, 얼마나 자주 확인하나요?",
  도전: "최근에 팀이 새로 시도한 일과 그 결과가 궁금해요.",
  배려: "새로 온 사람이 적응하도록 팀에서 어떻게 돕나요?",
  "상호 존중": "의견이 다를 때 팀은 어떻게 결정하나요?",
  창의성: "실무자가 낸 아이디어가 실제로 반영된 사례가 있나요?",
  책임감: "입사하면 처음부터 맡게 되는 일의 범위는 어디까지인가요?",
  "경제적 보상": "기본 연봉 말고 성과급과 복지는 어떤 기준으로 정해지나요?",
  "일과 삶의 균형": "바쁜 시기는 언제이고, 그때 근무 시간은 보통 어떤가요?",
  안정성: "이 팀의 앞으로 1년 계획과 인원 계획이 궁금해요.",
};
/** 공시로는 알 수 없어서 직접 물어봐야 하는 것 */
export function fitQuestions(wish: Wish, values: string[]): string[] {
  const work = wish.workStyle.length ? [`이 팀도 ${wish.workStyle.join("나 ")} 근무를 할 수 있나요?`] : ["이 팀의 근무 형태와 출퇴근 시간은 어떻게 되나요?"];
  const own = values.flatMap((v) => (ASK[v] ? [ASK[v]] : []));
  return [...work, ...(own.length ? own : [ASK.성취, ASK["상호 존중"]])].slice(0, 6);
}
